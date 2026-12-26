'use strict';

const { SUPABASE_CONFIG } = require('./config');

function isSupabaseConfigured() {
  return Boolean(
    SUPABASE_CONFIG.url &&
    SUPABASE_CONFIG.anonKey &&
    /^https?:\/\//i.test(SUPABASE_CONFIG.url) &&
    !SUPABASE_CONFIG.url.includes('YOUR_PROJECT_REF') &&
    !SUPABASE_CONFIG.anonKey.includes('YOUR_SUPABASE_ANON_KEY') &&
    !SUPABASE_CONFIG.anonKey.includes('YOUR_SUPABASE_PUBLISHABLE_KEY')
  );
}

function supabaseHeaders() {
  const headers = {
    apikey: SUPABASE_CONFIG.anonKey,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  // Only legacy JWT anon keys go in Authorization Bearer; modern sb_publishable_ keys use apikey only
  if (SUPABASE_CONFIG.anonKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${SUPABASE_CONFIG.anonKey}`;
  }
  return headers;
}

async function sendSupabaseOtp({ channel = 'email', email = '', phone = '', fullName = '' }) {
  const redirectTo = process.env.APP_URL || 'http://localhost:4000';
  const endpoint = channel === 'sms'
    ? `${SUPABASE_CONFIG.url}/auth/v1/otp`
    : `${SUPABASE_CONFIG.url}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`;
  const payload = channel === 'sms'
    ? {
        phone,
        create_user: true,
        data: fullName ? { full_name: fullName } : undefined,
      }
    : {
        email,
        create_user: true,
        data: fullName ? { full_name: fullName } : undefined,
      };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: supabaseHeaders(),
    body: JSON.stringify(payload),
  });

  let data = null;
  try { data = await res.json(); } catch {}

  if (!res.ok) {
    const msg = data?.msg || data?.error_description || data?.error || data?.message || `Supabase OTP request failed (${res.status})`;
    const err = new Error(msg);
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
    throw err;
  }

  return { sent: true, data };
}

async function verifySupabaseOtp({ channel = 'email', email = '', phone = '', token }) {
  const endpoint = `${SUPABASE_CONFIG.url}/auth/v1/verify`;
  const payload = channel === 'sms'
    ? { phone, token, type: 'sms' }
    : { email, token, type: 'email' };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: supabaseHeaders(),
    body: JSON.stringify(payload),
  });

  let data = null;
  try { data = await res.json(); } catch {}

  if (!res.ok) {
    const msg = data?.msg || data?.error_description || data?.error || data?.message || `Supabase OTP verification failed (${res.status})`;
    const err = new Error(msg);
    err.statusCode = res.status === 403 || res.status === 401 || res.status === 400 ? 401 : 502;
    throw err;
  }

  return {
    user: data?.user || null,
    accessToken: data?.access_token || '',
  };
}

async function verifySupabaseAccessToken(accessToken) {
  const endpoint = `${SUPABASE_CONFIG.url}/auth/v1/user`;
  const headers = {
    apikey: SUPABASE_CONFIG.anonKey,
    Authorization: `Bearer ${accessToken}`,
    Accept: 'application/json',
  };
  const res = await fetch(endpoint, { method: 'GET', headers });
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok || !data?.id) {
    const msg = data?.msg || data?.error_description || data?.error || data?.message || 'Invalid or expired Supabase sign-in link.';
    const err = new Error(msg);
    err.statusCode = 401;
    throw err;
  }
  return data;
}

module.exports = {
  isSupabaseConfigured,
  sendSupabaseOtp,
  verifySupabaseOtp,
  verifySupabaseAccessToken,
};
