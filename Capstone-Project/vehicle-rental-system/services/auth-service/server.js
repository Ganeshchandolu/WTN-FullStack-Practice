'use strict';

const http = require('node:http');
const os = require('node:os');
const crypto = require('node:crypto');
const { PORTS, SERVICE_URLS } = require('../shared/config');
const { JsonStore } = require('../shared/store');
const { hashPassword, verifyPassword, signToken, requireAuth } = require('../shared/auth');
const { Router, sendJson, sendError, createHealthPayload } = require('../shared/http');
const { serviceRequest } = require('../shared/client');
const { isSmtpConfigured, sendNotificationEmail } = require('../shared/mailer');
const { isDirectSmsConfigured, sendDirectSmsOtp } = require('../shared/sms');
const { isSupabaseConfigured, sendSupabaseOtp, verifySupabaseOtp, verifySupabaseAccessToken } = require('../shared/supabase-auth');

const OTP_TTL_MS = 5 * 60 * 1000;
const RESET_TTL_MS = 10 * 60 * 1000;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function getLanIp() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '';
}

function getGatewayBaseUrl(req) {
  if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL.replace(/\/+$/, '');
  let host = req.headers['x-forwarded-host'] || `localhost:${PORTS.gateway}`;
  const proto = req.headers['x-forwarded-proto'] || 'http';
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) {
    const lanIp = getLanIp();
    if (lanIp) host = `${lanIp}:${PORTS.gateway}`;
  }
  return `${proto}://${host}`;
}

function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

function verificationResultPage({ ok, title, message, redirectUrl = '/' }) {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${ok ? `<meta http-equiv="refresh" content="2;url=${esc(redirectUrl)}" />` : ''}
  <title>${esc(title)} — Vehicle Rental Management System</title>
  <style>
    body { margin:0; font-family:Inter,Segoe UI,Arial,sans-serif; background:#f5f7fb; color:#0f172a; display:grid; place-items:center; min-height:100vh; padding:20px; }
    .card { max-width:460px; width:100%; background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:32px; text-align:center; box-shadow:0 12px 30px rgba(15,23,42,0.08); }
    .badge { width:56px; height:56px; border-radius:50%; margin:0 auto 16px; display:grid; place-items:center; font-size:26px; font-weight:700; background:${ok ? '#dcfce7' : '#fee2e2'}; color:${ok ? '#15803d' : '#b91c1c'}; }
    h1 { margin:0 0 10px; font-size:1.35rem; }
    p { margin:0 0 22px; color:#475569; line-height:1.6; font-size:0.95rem; }
    a.btn { display:inline-block; background:#2563eb; color:#fff; text-decoration:none; font-weight:600; padding:11px 22px; border-radius:10px; font-size:0.94rem; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${ok ? '✓' : '✕'}</div>
    <h1>${esc(title)}</h1>
    <p>${esc(message)}</p>
    <a class="btn" href="${esc(redirectUrl)}">Continue to Sign In</a>
  </div>
</body>
</html>`;
}

function hashOtp(target, code) {
  return crypto.createHash('sha256').update(`${target}:${code}`).digest('hex');
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function normalizePhone(phone) {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '').trim();
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  return cleaned;
}

function nameFromIdentifier(channel, email, phone) {
  if (channel === 'sms' && phone) return `Driver ${phone.slice(-4)}`;
  const local = String(email || '').split('@')[0] || 'Customer';
  const cleaned = local.replace(/[._-]+/g, ' ').trim();
  if (!cleaned) return 'Customer';
  return cleaned.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 50);
}

const store = new JsonStore('auth-db.json', () => ({
  accounts: [
    {
      id: 'usr-admin-1',
      email: 'admin@driveflow.io',
      passwordHash: hashPassword('Admin@123'),
      role: 'admin',
      fullName: 'Elena Vance',
      createdAt: '2026-01-10T09:00:00.000Z',
    },
    {
      id: 'usr-cust-1',
      email: 'alex@driveflow.io',
      passwordHash: hashPassword('Customer@123'),
      role: 'customer',
      fullName: 'Alex Rivera',
      createdAt: '2026-02-14T11:30:00.000Z',
    },
    {
      id: 'usr-cust-2',
      email: 'maya@driveflow.io',
      passwordHash: hashPassword('Customer@123'),
      role: 'customer',
      fullName: 'Maya Chen',
      createdAt: '2026-03-02T15:15:00.000Z',
    },
  ],
}));

const router = new Router();

router.get('/health', (req, res) => {
  const db = store.read();
  sendJson(res, 200, createHealthPayload('AuthService', PORTS.auth, {
    accountsCount: db.accounts.length,
    supabaseConfigured: isSupabaseConfigured(),
    dependencies: ['UserService', 'NotificationService'],
  }));
});

router.get('/supabase/status', (req, res) => {
  const configured = isSupabaseConfigured();
  sendJson(res, 200, {
    configured,
    mode: configured ? 'supabase' : 'dev_fallback',
    channels: ['email', 'sms'],
    expiresMinutes: OTP_TTL_MS / 60000,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
  });
});

router.post('/supabase/otp/request', async (req, res) => {
  const { channel = 'email', email = '', phone = '', fullName = '' } = req.body || {};
  const cleanChannel = channel === 'sms' ? 'sms' : 'email';
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = normalizePhone(phone);
  const cleanName = String(fullName || '').trim();

  if (cleanChannel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return sendError(res, 400, 'Please enter a valid email address.');
  }
  if (cleanChannel === 'sms' && !/^\+\d{8,15}$/.test(cleanPhone)) {
    return sendError(res, 400, 'Please enter a valid phone number with country code (e.g. +919876543210 or +15551234567).');
  }

  const target = cleanChannel === 'sms' ? cleanPhone : cleanEmail;
  const now = Date.now();
  const db = store.read();
  const otps = Array.isArray(db.otps) ? db.otps : [];
  const recent = otps
    .filter((o) => o.target === target && !o.used)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)[0];

  if (recent && now - recent.createdAtMs < OTP_RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - recent.createdAtMs)) / 1000);
    return sendError(res, 429, `Please wait ${waitSec}s before requesting another OTP.`);
  }

  const existingAccount = db.accounts.find((a) =>
    cleanChannel === 'sms' ? a.phone === cleanPhone : a.email === cleanEmail
  );

  if (cleanChannel === 'sms' && isDirectSmsConfigured()) {
    const code = generateSixDigitOtp();
    try {
      const smsResult = await sendDirectSmsOtp({ phone: cleanPhone, code });
      store.update((state) => {
        if (!Array.isArray(state.otps)) state.otps = [];
        state.otps = state.otps.filter((o) => o.expiresAtMs > now && o.target !== target);
        state.otps.push({
          id: `sms-${crypto.randomUUID().slice(0, 8)}`,
          target,
          channel: 'sms',
          provider: 'sms_fallback',
          fullName: cleanName || existingAccount?.fullName || nameFromIdentifier('sms', '', cleanPhone),
          codeHash: hashOtp(target, code),
          attempts: 0,
          used: false,
          createdAtMs: now,
          expiresAtMs: now + OTP_TTL_MS,
        });
      });

      return sendJson(res, 200, {
        channel: 'sms',
        target: cleanPhone,
        existingAccount: Boolean(existingAccount),
        provider: smsResult.provider,
        otpSent: true,
        expiresInSeconds: OTP_TTL_MS / 1000,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
        message: `6-digit OTP sent via SMS to ${cleanPhone}.`,
      });
    } catch (err) {
      return sendError(res, 502, `SMS Error: ${err.message}`);
    }
  }

  if (isSupabaseConfigured()) {
    try {
      await sendSupabaseOtp({
        channel: cleanChannel,
        email: cleanEmail,
        phone: cleanPhone,
        fullName: cleanName || existingAccount?.fullName || '',
      });

      // Track cooldown timestamp only (Supabase verifies the actual OTP)
      store.update((state) => {
        if (!Array.isArray(state.otps)) state.otps = [];
        state.otps = state.otps.filter((o) => o.expiresAtMs > now && o.target !== target);
        state.otps.push({
          id: `supa-${crypto.randomUUID().slice(0, 8)}`,
          target,
          channel: cleanChannel,
          provider: 'supabase',
          fullName: cleanName || existingAccount?.fullName || nameFromIdentifier(cleanChannel, cleanEmail, cleanPhone),
          createdAtMs: now,
          expiresAtMs: now + OTP_TTL_MS,
          used: false,
        });
      });

      return sendJson(res, 200, {
        channel: cleanChannel,
        target,
        existingAccount: Boolean(existingAccount),
        provider: 'supabase',
        otpSent: true,
        expiresInSeconds: OTP_TTL_MS / 1000,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
        message: cleanChannel === 'sms'
          ? `Verification code sent via Supabase SMS to ${cleanPhone}.`
          : `Verification code sent via Supabase Email to ${cleanEmail}.`,
      });
    } catch (err) {
      if (cleanChannel === 'sms' && /unsupported phone provider|phone provider|sms|twilio/i.test(err.message || '')) {
        const code = generateSixDigitOtp();
        store.update((state) => {
          if (!Array.isArray(state.otps)) state.otps = [];
          state.otps = state.otps.filter((o) => o.expiresAtMs > now && o.target !== target);
          state.otps.push({
            id: `sms-${crypto.randomUUID().slice(0, 8)}`,
            target,
            channel: 'sms',
            provider: 'sms_fallback',
            fullName: cleanName || existingAccount?.fullName || nameFromIdentifier('sms', '', cleanPhone),
            codeHash: hashOtp(target, code),
            attempts: 0,
            used: false,
            createdAtMs: now,
            expiresAtMs: now + OTP_TTL_MS,
          });
        });

        console.log(`[AuthService SMS OTP Fallback] ${cleanPhone} -> ${code}`);

        return sendJson(res, 200, {
          channel: 'sms',
          target: cleanPhone,
          existingAccount: Boolean(existingAccount),
          provider: 'sms_fallback',
          otpSent: false,
          devOtp: code,
          expiresInSeconds: OTP_TTL_MS / 1000,
          resendCooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
          message: 'Supabase SMS provider (Twilio) is not configured yet. Use the 6-digit SMS code below to sign in.',
        });
      }
      return sendError(res, err.statusCode || 502, `Supabase OTP Error: ${err.message}`);
    }
  }

  // Dev fallback when SUPABASE_URL / SUPABASE_ANON_KEY are not yet configured in .env
  const code = generateSixDigitOtp();
  store.update((state) => {
    if (!Array.isArray(state.otps)) state.otps = [];
    state.otps = state.otps.filter((o) => o.expiresAtMs > now && o.target !== target);
    state.otps.push({
      id: `otp-${crypto.randomUUID().slice(0, 8)}`,
      target,
      channel: cleanChannel,
      provider: 'dev_fallback',
      fullName: cleanName || existingAccount?.fullName || nameFromIdentifier(cleanChannel, cleanEmail, cleanPhone),
      codeHash: hashOtp(target, code),
      attempts: 0,
      used: false,
      createdAtMs: now,
      expiresAtMs: now + OTP_TTL_MS,
    });
  });

  console.log(`[AuthService Supabase OTP Dev Fallback] ${cleanChannel.toUpperCase()} ${target} -> ${code}`);

  sendJson(res, 200, {
    channel: cleanChannel,
    target,
    existingAccount: Boolean(existingAccount),
    provider: 'dev_fallback',
    otpSent: false,
    devOtp: code,
    expiresInSeconds: OTP_TTL_MS / 1000,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
    message: 'Supabase keys are not configured in .env yet. Use the development OTP code below to test login.',
  });
});

router.post('/supabase/otp/verify', async (req, res) => {
  const { channel = 'email', email = '', phone = '', otp = '', fullName = '' } = req.body || {};
  const cleanChannel = channel === 'sms' ? 'sms' : 'email';
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = normalizePhone(phone);
  const cleanOtp = String(otp || '').replace(/\D/g, '').trim();

  if (cleanChannel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return sendError(res, 400, 'Please provide a valid email address.');
  }
  if (cleanChannel === 'sms' && !/^\+\d{8,15}$/.test(cleanPhone)) {
    return sendError(res, 400, 'Please provide a valid phone number with country code.');
  }
  if (!/^\d{6,8}$/.test(cleanOtp)) {
    return sendError(res, 400, 'Please enter a valid 6-to-8-digit OTP code.');
  }

  const target = cleanChannel === 'sms' ? cleanPhone : cleanEmail;
  let verifiedName = String(fullName || '').trim();
  let supabaseUserId = null;

  const localFallback = (store.read().otps || []).find(
    (o) => o.target === target && !o.used && (o.provider === 'dev_fallback' || o.provider === 'sms_fallback')
  );

  if (isSupabaseConfigured() && !localFallback) {
    try {
      const supaRes = await verifySupabaseOtp({
        channel: cleanChannel,
        email: cleanEmail,
        phone: cleanPhone,
        token: cleanOtp,
      });
      supabaseUserId = supaRes.user?.id || null;
      verifiedName = verifiedName || supaRes.user?.user_metadata?.full_name || '';
      store.update((state) => {
        if (Array.isArray(state.otps)) {
          state.otps = state.otps.filter((o) => o.target !== target);
        }
      });
    } catch (err) {
      return sendError(res, err.statusCode || 401, `Supabase OTP verification failed: ${err.message}`);
    }
  } else {
    const now = Date.now();
    const check = store.update((state) => {
      if (!Array.isArray(state.otps)) state.otps = [];
      const record = state.otps.find((o) => o.target === target && !o.used && (o.provider === 'dev_fallback' || o.provider === 'sms_fallback'));
      if (!record) return { error: 'No active OTP found. Please request a new code.', status: 400 };
      if (record.expiresAtMs < now) {
        state.otps = state.otps.filter((o) => o.id !== record.id);
        return { error: 'This OTP has expired. Please request a new code.', status: 400 };
      }
      if (record.attempts >= OTP_MAX_ATTEMPTS) {
        state.otps = state.otps.filter((o) => o.id !== record.id);
        return { error: 'Too many invalid attempts. Please request a new code.', status: 429 };
      }

      const expected = Buffer.from(record.codeHash, 'hex');
      const actual = Buffer.from(hashOtp(target, cleanOtp), 'hex');
      const match = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
      if (!match) {
        record.attempts += 1;
        const left = Math.max(0, OTP_MAX_ATTEMPTS - record.attempts);
        if (left === 0) {
          state.otps = state.otps.filter((o) => o.id !== record.id);
          return { error: 'Invalid OTP. Maximum attempts reached; request a new code.', status: 429 };
        }
        return { error: `Invalid OTP code. ${left} attempt${left === 1 ? '' : 's'} remaining.`, status: 401 };
      }

      record.used = true;
      const savedName = record.fullName;
      state.otps = state.otps.filter((o) => o.id !== record.id);
      return { ok: true, savedName };
    });

    if (!check.ok) return sendError(res, check.status || 400, check.error);
    verifiedName = verifiedName || check.savedName || '';
  }

  let account = store.read().accounts.find((a) =>
    cleanChannel === 'sms' ? a.phone === cleanPhone : a.email === cleanEmail
  );
  let isNewUser = false;
  let profile = null;

  if (!account) {
    isNewUser = true;
    const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const resolvedName = verifiedName || nameFromIdentifier(cleanChannel, cleanEmail, cleanPhone);
    const resolvedEmail = cleanEmail || `${cleanPhone.replace(/\D/g, '')}@phone.rental.local`;
    const createdAt = new Date().toISOString();

    account = {
      id: userId,
      email: resolvedEmail,
      phone: cleanPhone || '',
      passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
      role: 'customer',
      fullName: resolvedName,
      authProvider: 'supabase_otp',
      supabaseUserId,
      createdAt,
    };

    store.update((state) => {
      state.accounts.push(account);
    });

    profile = {
      id: userId,
      fullName: resolvedName,
      email: resolvedEmail,
      phone: cleanPhone || '',
      driverLicense: '',
      address: '',
      role: 'customer',
      status: 'active',
      createdAt,
    };

    try {
      const userRes = await serviceRequest(SERVICE_URLS.user, 'POST', '/users', { body: profile });
      if (userRes.ok && userRes.data?.user) profile = userRes.data.user;
    } catch (err) {
      console.warn('[AuthService Supabase OTP] UserService sync warning:', err.message);
    }

    try {
      await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
        body: {
          userId,
          recipientEmail: resolvedEmail,
          type: 'account_welcome',
          title: 'Welcome to Vehicle Rental Management System!',
          message: `Hi ${resolvedName}, your account has been verified with Supabase ${cleanChannel.toUpperCase()} OTP. Browse our fleet and book anytime.`,
          channels: ['in_app', cleanChannel === 'sms' ? 'sms' : 'email'],
        },
      });
    } catch (err) {
      console.warn('[AuthService Supabase OTP] NotificationService warning:', err.message);
    }
  } else {
    profile = {
      id: account.id,
      email: account.email,
      phone: account.phone || cleanPhone || '',
      fullName: account.fullName,
      role: account.role,
      status: 'active',
      createdAt: account.createdAt,
    };
    try {
      const userRes = await serviceRequest(SERVICE_URLS.user, 'GET', `/users/${encodeURIComponent(account.id)}`);
      if (userRes.ok && userRes.data?.user) {
        profile = userRes.data.user;
        if (profile.status === 'suspended') {
          return sendError(res, 403, 'Your account has been suspended. Please contact support.');
        }
      }
    } catch (err) {
      console.warn('[AuthService Supabase OTP] Could not fetch UserService profile:', err.message);
    }
  }

  const token = signToken({
    sub: account.id,
    email: account.email,
    role: account.role,
    fullName: profile.fullName || account.fullName,
    authProvider: 'supabase_otp',
  });

  sendJson(res, isNewUser ? 201 : 200, { token, user: profile, isNewUser });
});

router.post('/supabase/session', async (req, res) => {
  const { accessToken } = req.body || {};
  if (!accessToken || typeof accessToken !== 'string') {
    return sendError(res, 400, 'Supabase access token is required.');
  }
  if (!isSupabaseConfigured()) {
    return sendError(res, 503, 'Supabase is not configured on the server.');
  }

  let supaUser;
  try {
    supaUser = await verifySupabaseAccessToken(accessToken);
  } catch (err) {
    return sendError(res, err.statusCode || 401, err.message);
  }

  const cleanEmail = String(supaUser.email || '').trim().toLowerCase();
  const cleanPhone = normalizePhone(supaUser.phone || '');
  const metaName = String(supaUser.user_metadata?.full_name || '').trim();

  let account = store.read().accounts.find((a) =>
    (cleanEmail && a.email === cleanEmail) || (cleanPhone && a.phone === cleanPhone)
  );
  let isNewUser = false;
  let profile = null;

  if (!account) {
    isNewUser = true;
    const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const resolvedName = metaName || nameFromIdentifier(cleanEmail ? 'email' : 'sms', cleanEmail, cleanPhone);
    const resolvedEmail = cleanEmail || `${cleanPhone.replace(/\D/g, '')}@phone.rental.local`;
    const createdAt = new Date().toISOString();

    account = {
      id: userId,
      email: resolvedEmail,
      phone: cleanPhone || '',
      passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
      role: 'customer',
      fullName: resolvedName,
      authProvider: 'supabase_magic_link',
      supabaseUserId: supaUser.id,
      createdAt,
    };

    store.update((state) => {
      state.accounts.push(account);
    });

    profile = {
      id: userId,
      fullName: resolvedName,
      email: resolvedEmail,
      phone: cleanPhone || '',
      driverLicense: '',
      address: '',
      role: 'customer',
      status: 'active',
      createdAt,
    };

    try {
      const userRes = await serviceRequest(SERVICE_URLS.user, 'POST', '/users', { body: profile });
      if (userRes.ok && userRes.data?.user) profile = userRes.data.user;
    } catch (err) {
      console.warn('[AuthService Supabase Link] UserService sync warning:', err.message);
    }

    try {
      await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
        body: {
          userId,
          recipientEmail: resolvedEmail,
          type: 'account_welcome',
          title: 'Welcome to Vehicle Rental Management System!',
          message: `Hi ${resolvedName}, your email has been verified via Supabase Sign-In. Browse our fleet and book anytime.`,
          channels: ['in_app', 'email'],
        },
      });
    } catch (err) {
      console.warn('[AuthService Supabase Link] NotificationService warning:', err.message);
    }
  } else {
    profile = {
      id: account.id,
      email: account.email,
      phone: account.phone || cleanPhone || '',
      fullName: account.fullName,
      role: account.role,
      status: 'active',
      createdAt: account.createdAt,
    };
    try {
      const userRes = await serviceRequest(SERVICE_URLS.user, 'GET', `/users/${encodeURIComponent(account.id)}`);
      if (userRes.ok && userRes.data?.user) {
        profile = userRes.data.user;
        if (profile.status === 'suspended') {
          return sendError(res, 403, 'Your account has been suspended. Please contact support.');
        }
      }
    } catch (err) {
      console.warn('[AuthService Supabase Link] Could not fetch UserService profile:', err.message);
    }
  }

  const token = signToken({
    sub: account.id,
    email: account.email,
    role: account.role,
    fullName: profile.fullName || account.fullName,
    authProvider: 'supabase_magic_link',
  });

  sendJson(res, isNewUser ? 201 : 200, { token, user: profile, isNewUser });
});

router.post('/register', async (req, res) => {
  const { fullName, email, password, phone = '', driverLicense = '', address = '' } = req.body || {};
  const cleanName = String(fullName || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (cleanName.length < 2) return sendError(res, 400, 'Please enter your full name (at least 2 characters).');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return sendError(res, 400, 'Please provide a valid email address.');
  if (cleanPassword.length < 6) return sendError(res, 400, 'Password must be at least 6 characters long.');

  const existing = store.read().accounts.find((a) => a.email === cleanEmail);
  if (existing) return sendError(res, 409, 'An account with this email address already exists.');

  const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const verificationToken = crypto.randomBytes(24).toString('hex');
  const verificationCode = generateSixDigitOtp();
  const account = {
    id: userId,
    email: cleanEmail,
    passwordHash: hashPassword(cleanPassword),
    role: 'customer',
    fullName: cleanName,
    emailVerified: false,
    verificationToken,
    verificationCodeHash: hashOtp(`verify:${cleanEmail}`, verificationCode),
    verificationExpiresAtMs: nowMs + VERIFY_TTL_MS,
    verificationSentAtMs: nowMs,
    createdAt: now,
  };

  store.update((db) => {
    db.accounts.push(account);
  });

  let profile = {
    id: userId,
    fullName: cleanName,
    email: cleanEmail,
    phone: String(phone || '').trim(),
    driverLicense: String(driverLicense || '').trim(),
    address: String(address || '').trim(),
    role: 'customer',
    status: 'active',
    emailVerified: false,
    createdAt: now,
  };

  try {
    const userRes = await serviceRequest(SERVICE_URLS.user, 'POST', '/users', { body: profile });
    if (userRes.ok && userRes.data?.user) {
      profile = userRes.data.user;
    }
  } catch (err) {
    console.warn('[AuthService] UserService sync warning:', err.message);
  }

  const verifyUrl = `${getGatewayBaseUrl(req)}/api/auth/verify-email?token=${encodeURIComponent(verificationToken)}`;
  const smtpReady = isSmtpConfigured();

  if (smtpReady) {
    sendNotificationEmail({
      to: cleanEmail,
      subject: 'Verify & Activate Your Vehicle Rental Account',
      message: `Hi ${cleanName}, click "Accept & Verify Account" below (when on the same Wi-Fi) OR enter the 6-digit verification code ${verificationCode} on the signup screen to activate your account.`,
      type: 'account_verification',
      actionLabel: 'Accept & Verify Account',
      actionUrl: verifyUrl,
      metadata: {
        'Verification Code': verificationCode,
        Email: cleanEmail,
        Name: cleanName,
        'Valid For': '24 Hours',
      },
    }).catch((err) => {
      console.warn('[AuthService] Verification email failed:', err.message);
    });
  } else {
    console.log(`[AuthService Dev Verify] ${cleanEmail} -> Code: ${verificationCode} | Link: ${verifyUrl}`);
  }

  try {
    await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
      body: {
        userId,
        recipientEmail: cleanEmail,
        type: 'account_welcome',
        title: 'Verify your Vehicle Rental account',
        message: `Hi ${cleanName}, we sent an activation link to ${cleanEmail}. Click Accept & Verify Account in your email to sign in.`,
        channels: ['in_app'],
      },
    });
  } catch (err) {
    console.warn('[AuthService] NotificationService warning:', err.message);
  }

  sendJson(res, 201, {
    requiresVerification: true,
    email: cleanEmail,
    emailSent: smtpReady,
    ...(smtpReady ? {} : { devVerifyUrl: verifyUrl, devVerifyCode: verificationCode }),
    user: profile,
    message: smtpReady
      ? `Verification email sent to ${cleanEmail}. Click "Accept & Verify Account" in your email or enter the 6-digit code below.`
      : `Account created for ${cleanEmail}. Verify using the link or 6-digit code below.`,
  });
});

router.get('/verify-email', async (req, res) => {
  const token = String(req.query?.token || '').trim();
  if (!token) {
    return sendHtml(res, 400, verificationResultPage({
      ok: false,
      title: 'Missing Verification Token',
      message: 'The verification link is incomplete. Please request a new verification email from the Sign In page.',
    }));
  }

  const now = Date.now();
  const result = store.update((db) => {
    const acc = db.accounts.find((a) => a.verificationToken === token);
    if (!acc) return { error: 'This verification link is invalid or has already been used.' };
    if (acc.verificationExpiresAtMs && acc.verificationExpiresAtMs < now) {
      return { error: 'This verification link has expired. Please request a new verification email.' };
    }
    acc.emailVerified = true;
    delete acc.verificationToken;
    delete acc.verificationCodeHash;
    delete acc.verificationExpiresAtMs;
    return { email: acc.email, fullName: acc.fullName, id: acc.id };
  });

  if (result.error) {
    return sendHtml(res, 400, verificationResultPage({
      ok: false,
      title: 'Verification Failed',
      message: result.error,
    }));
  }

  try {
    await serviceRequest(SERVICE_URLS.user, 'PUT', `/users/${encodeURIComponent(result.id)}`, {
      body: { emailVerified: true },
    });
  } catch {
    // Non-blocking sync
  }

  const redirectUrl = `/?verified=1&email=${encodeURIComponent(result.email)}`;
  return sendHtml(res, 200, verificationResultPage({
    ok: true,
    title: 'Account Verified!',
    message: `Thank you, ${result.fullName}. Your email (${result.email}) is now verified and active. Redirecting you to Sign In...`,
    redirectUrl,
  }));
});

router.post('/verify-email-code', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const cleanCode = String(req.body?.code || '').replace(/\D/g, '').trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return sendError(res, 400, 'Please enter a valid email address.');
  }
  if (!/^\d{6}$/.test(cleanCode)) {
    return sendError(res, 400, 'Please enter the 6-digit verification code sent to your email.');
  }

  const now = Date.now();
  const result = store.update((db) => {
    const acc = db.accounts.find((a) => a.email === cleanEmail);
    if (!acc) return { error: 'No account found with this email address.', status: 404 };
    if (acc.emailVerified !== false) return { alreadyVerified: true, account: acc };
    if (acc.verificationExpiresAtMs && acc.verificationExpiresAtMs < now) {
      return { error: 'This verification code has expired. Please resend a new verification email.', status: 400 };
    }
    if (!acc.verificationCodeHash) {
      return { error: 'Please click Resend Verification Email to get a 6-digit verification code.', status: 400 };
    }
    const expected = Buffer.from(acc.verificationCodeHash, 'hex');
    const actual = Buffer.from(hashOtp(`verify:${cleanEmail}`, cleanCode), 'hex');
    const match = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    if (!match) {
      return { error: 'Invalid 6-digit verification code. Please check your email and try again.', status: 401 };
    }
    acc.emailVerified = true;
    delete acc.verificationToken;
    delete acc.verificationCodeHash;
    delete acc.verificationExpiresAtMs;
    return { account: acc };
  });

  if (result.error) return sendError(res, result.status, result.error);

  const account = result.account;
  let profile = {
    id: account.id,
    email: account.email,
    fullName: account.fullName,
    role: account.role,
    status: 'active',
    emailVerified: true,
    createdAt: account.createdAt,
  };

  try {
    await serviceRequest(SERVICE_URLS.user, 'PUT', `/users/${encodeURIComponent(account.id)}`, {
      body: { emailVerified: true },
    });
    const userRes = await serviceRequest(SERVICE_URLS.user, 'GET', `/users/${encodeURIComponent(account.id)}`);
    if (userRes.ok && userRes.data?.user) profile = userRes.data.user;
  } catch {
    // Non-blocking sync
  }

  const token = signToken({
    sub: account.id,
    email: account.email,
    role: account.role,
    fullName: profile.fullName || account.fullName,
  });

  sendJson(res, 200, {
    verified: true,
    token,
    user: profile,
    message: 'Email verified! Your account is now active.',
  });
});

router.post('/resend-verification', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return sendError(res, 400, 'Please enter a valid email address.');
  }

  const nowMs = Date.now();
  const verificationCode = generateSixDigitOtp();
  const check = store.update((db) => {
    const acc = db.accounts.find((a) => a.email === cleanEmail);
    if (!acc) return { error: 'No account found with this email address.', status: 404 };
    if (acc.emailVerified !== false) return { error: 'This email is already verified. You can sign in directly.', status: 400 };
    if (acc.verificationSentAtMs && nowMs - acc.verificationSentAtMs < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (nowMs - acc.verificationSentAtMs)) / 1000);
      return { error: `Please wait ${waitSec}s before requesting another verification email.`, status: 429 };
    }
    acc.verificationToken = crypto.randomBytes(24).toString('hex');
    acc.verificationCodeHash = hashOtp(`verify:${cleanEmail}`, verificationCode);
    acc.verificationExpiresAtMs = nowMs + VERIFY_TTL_MS;
    acc.verificationSentAtMs = nowMs;
    return { token: acc.verificationToken, code: verificationCode, fullName: acc.fullName, email: acc.email };
  });

  if (check.error) return sendError(res, check.status, check.error);

  const verifyUrl = `${getGatewayBaseUrl(req)}/api/auth/verify-email?token=${encodeURIComponent(check.token)}`;
  const smtpReady = isSmtpConfigured();

  if (smtpReady) {
    sendNotificationEmail({
      to: check.email,
      subject: 'Verify & Activate Your Vehicle Rental Account',
      message: `Hi ${check.fullName}, click "Accept & Verify Account" below (when on the same Wi-Fi) OR enter the 6-digit verification code ${check.code} on the signup screen.`,
      type: 'account_verification',
      actionLabel: 'Accept & Verify Account',
      actionUrl: verifyUrl,
      metadata: { 'Verification Code': check.code, Email: check.email, 'Valid For': '24 Hours' },
    }).catch((err) => {
      console.warn('[AuthService] Resend verification failed:', err.message);
    });
  } else {
    console.log(`[AuthService Dev Verify] ${check.email} -> Code: ${check.code} | Link: ${verifyUrl}`);
  }

  sendJson(res, 200, {
    sent: true,
    emailSent: smtpReady,
    ...(smtpReady ? {} : { devVerifyUrl: verifyUrl, devVerifyCode: check.code }),
    message: smtpReady
      ? `Verification email re-sent to ${check.email}. Click Accept & Verify Account or enter the 6-digit code.`
      : 'Verification link and code generated.',
  });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (!cleanEmail || !cleanPassword) {
    return sendError(res, 400, 'Email and password are required.');
  }

  const account = store.read().accounts.find((a) => a.email === cleanEmail);
  if (!account || !verifyPassword(cleanPassword, account.passwordHash)) {
    return sendError(res, 401, 'Invalid email or password.');
  }

  if (account.emailVerified === false) {
    return sendJson(res, 403, {
      error: 'Please verify your email address first. Open the verification email and click "Accept & Verify Account".',
      needsVerification: true,
      email: account.email,
    });
  }

  let profile = {
    id: account.id,
    email: account.email,
    fullName: account.fullName,
    role: account.role,
    status: 'active',
    createdAt: account.createdAt,
  };

  try {
    const userRes = await serviceRequest(SERVICE_URLS.user, 'GET', `/users/${encodeURIComponent(account.id)}`);
    if (userRes.ok && userRes.data?.user) {
      profile = userRes.data.user;
      if (profile.status === 'suspended') {
        return sendError(res, 403, 'Your account has been suspended. Please contact support.');
      }
    }
  } catch (err) {
    console.warn('[AuthService] Could not fetch UserService profile:', err.message);
  }

  const token = signToken({
    sub: account.id,
    email: account.email,
    role: account.role,
    fullName: profile.fullName || account.fullName,
  });

  sendJson(res, 200, { token, user: profile });
});

router.post('/password-reset/request', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return sendError(res, 400, 'Please enter a valid email address.');
  }

  const now = Date.now();
  const db = store.read();
  const account = db.accounts.find((a) => a.email === cleanEmail);
  if (!account) {
    return sendError(res, 404, 'No account found with that email address.');
  }

  const resets = Array.isArray(db.passwordResets) ? db.passwordResets : [];
  const recent = resets.find((r) => r.email === cleanEmail && !r.used);
  if (recent && now - recent.createdAtMs < OTP_RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - recent.createdAtMs)) / 1000);
    return sendError(res, 429, `Please wait ${waitSec}s before requesting another reset code.`);
  }

  const code = generateSixDigitOtp();
  store.update((state) => {
    if (!Array.isArray(state.passwordResets)) state.passwordResets = [];
    state.passwordResets = state.passwordResets.filter((r) => r.expiresAtMs > now && r.email !== cleanEmail);
    state.passwordResets.push({
      id: `rst-${crypto.randomUUID().slice(0, 8)}`,
      email: cleanEmail,
      codeHash: hashOtp(`reset:${cleanEmail}`, code),
      attempts: 0,
      used: false,
      createdAtMs: now,
      expiresAtMs: now + RESET_TTL_MS,
    });
  });

  const smtpReady = isSmtpConfigured();
  if (smtpReady) {
    sendNotificationEmail({
      to: cleanEmail,
      subject: 'Password Reset Code — Vehicle Rental Management System',
      message: `Hi ${account.fullName}, use the 6-digit reset code below to set a new password for your Vehicle Rental account. This code expires in 10 minutes.`,
      type: 'password_reset',
      metadata: {
        'Reset Code': code,
        Email: cleanEmail,
        'Expires In': '10 Minutes',
      },
    }).catch((err) => {
      console.warn('[AuthService] Password reset email failed:', err.message);
    });
  } else {
    console.log(`[AuthService Dev Password Reset] ${cleanEmail} -> ${code}`);
  }

  sendJson(res, 200, {
    sent: true,
    email: cleanEmail,
    emailSent: smtpReady,
    ...(smtpReady ? {} : { devCode: code }),
    expiresInSeconds: RESET_TTL_MS / 1000,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
    message: smtpReady
      ? `A 6-digit password reset code has been sent to ${cleanEmail}.`
      : 'SMTP not configured. Use the development reset code below.',
  });
});

router.post('/password-reset/confirm', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const cleanCode = String(req.body?.code || '').replace(/\D/g, '').trim();
  const newPassword = String(req.body?.newPassword || '');

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return sendError(res, 400, 'Please enter a valid email address.');
  }
  if (!/^\d{6}$/.test(cleanCode)) {
    return sendError(res, 400, 'Please enter the 6-digit reset code sent to your email.');
  }
  if (newPassword.length < 6) {
    return sendError(res, 400, 'New password must be at least 6 characters long.');
  }

  const now = Date.now();
  const result = store.update((state) => {
    if (!Array.isArray(state.passwordResets)) state.passwordResets = [];
    const record = state.passwordResets.find((r) => r.email === cleanEmail && !r.used);
    if (!record) return { error: 'No active reset request found. Please request a new reset code.', status: 400 };
    if (record.expiresAtMs < now) {
      state.passwordResets = state.passwordResets.filter((r) => r.id !== record.id);
      return { error: 'This reset code has expired. Please request a new one.', status: 400 };
    }
    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      state.passwordResets = state.passwordResets.filter((r) => r.id !== record.id);
      return { error: 'Too many invalid attempts. Please request a new reset code.', status: 429 };
    }

    const expected = Buffer.from(record.codeHash, 'hex');
    const actual = Buffer.from(hashOtp(`reset:${cleanEmail}`, cleanCode), 'hex');
    const match = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    if (!match) {
      record.attempts += 1;
      return { error: 'Invalid reset code. Please check your email and try again.', status: 401 };
    }

    const acc = state.accounts.find((a) => a.email === cleanEmail);
    if (!acc) return { error: 'Account not found.', status: 404 };

    acc.passwordHash = hashPassword(newPassword);
    acc.emailVerified = true;
    delete acc.verificationToken;
    delete acc.verificationExpiresAtMs;
    state.passwordResets = state.passwordResets.filter((r) => r.id !== record.id);
    return { ok: true, email: acc.email, fullName: acc.fullName };
  });

  if (result.error) return sendError(res, result.status, result.error);

  if (isSmtpConfigured()) {
    sendNotificationEmail({
      to: result.email,
      subject: 'Password Updated — Vehicle Rental Management System',
      message: `Hi ${result.fullName}, your Vehicle Rental password was successfully reset. If you did not perform this change, please contact ganeshchandolu9@gmail.com immediately.`,
      type: 'password_reset_confirmed',
      metadata: { Email: result.email },
    }).catch(() => {});
  }

  sendJson(res, 200, {
    reset: true,
    email: result.email,
    message: 'Password updated successfully! You can now sign in with your new password.',
  });
});

router.get('/verify', (req, res) => {
  const auth = requireAuth(req, res);
  if (!auth) return;
  sendJson(res, 200, {
    valid: true,
    user: { id: auth.sub, email: auth.email, role: auth.role, fullName: auth.fullName },
  });
});

router.get('/me', async (req, res) => {
  const auth = requireAuth(req, res);
  if (!auth) return;

  try {
    const userRes = await serviceRequest(SERVICE_URLS.user, 'GET', `/users/${encodeURIComponent(auth.sub)}`);
    if (userRes.ok && userRes.data?.user) {
      return sendJson(res, 200, { user: userRes.data.user });
    }
  } catch {
    // Fallback to token claims
  }

  const account = store.read().accounts.find((a) => a.id === auth.sub);
  if (!account) return sendError(res, 404, 'Account not found.');
  sendJson(res, 200, {
    user: {
      id: account.id,
      email: account.email,
      fullName: account.fullName,
      role: account.role,
      status: 'active',
      createdAt: account.createdAt,
    },
  });
});

const server = http.createServer((req, res) => router.handle(req, res));
server.listen(PORTS.auth, '127.0.0.1', () => {
  console.log(`[AuthService] running on http://127.0.0.1:${PORTS.auth}`);
});
