'use strict';

const net = require('node:net');
const tls = require('node:tls');
const { SMTP_CONFIG } = require('./config');

function isSmtpConfigured() {
  return Boolean(
    SMTP_CONFIG.user &&
    SMTP_CONFIG.pass &&
    !SMTP_CONFIG.user.includes('your-email@gmail.com') &&
    SMTP_CONFIG.pass.length >= 8
  );
}

function sendSmtpMessage({ host, port, user, pass, from, to, subject, text, html, timeoutMs = 12000 }) {
  return new Promise((resolve, reject) => {
    const useStartTls = Number(port) === 587;
    let activeSocket = useStartTls
      ? net.connect({ host, port, family: 4 })
      : tls.connect({ host, port, family: 4, servername: host });

    let buffer = '';
    let settled = false;
    const waiters = [];

    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { activeSocket.destroy(); } catch {}
      reject(err);
    };

    const timer = setTimeout(() => fail(new Error('SMTP connection timed out.')), timeoutMs);

    function attachSocketListeners(sock) {
      sock.on('error', (err) => { clearTimeout(timer); fail(err); });
      sock.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        while (waiters.length > 0) {
          const lines = buffer.split(/\r?\n/);
          let endIdx = -1;
          for (let i = 0; i < lines.length - 1; i++) {
            if (/^\d{3} /.test(lines[i])) {
              endIdx = i;
              break;
            }
          }
          if (endIdx === -1) break;
          const responseLines = lines.slice(0, endIdx + 1);
          buffer = lines.slice(endIdx + 1).join('\r\n');
          const full = responseLines.join('\n');
          const code = Number(responseLines[responseLines.length - 1].slice(0, 3));
          const waiter = waiters.shift();
          waiter.resolve({ code, text: full });
        }
      });
    }

    attachSocketListeners(activeSocket);

    function readResponse() {
      return new Promise((res, rej) => waiters.push({ resolve: res, reject: rej }));
    }

    async function command(line, expectedCodes) {
      activeSocket.write(`${line}\r\n`);
      const resp = await readResponse();
      if (!expectedCodes.includes(resp.code)) {
        throw new Error(`SMTP error for "${line.split(' ')[0]}": ${resp.text}`);
      }
      return resp;
    }

    function upgradeToTls(sock) {
      return new Promise((res, rej) => {
        const tlsSock = tls.connect({ socket: sock, servername: host }, () => res(tlsSock));
        tlsSock.once('error', rej);
      });
    }

    (async () => {
      try {
        const greeting = await readResponse();
        if (greeting.code !== 220) throw new Error(`Unexpected SMTP greeting: ${greeting.text}`);

        await command('EHLO vehicle-rental.local', [250]);

        if (useStartTls) {
          await command('STARTTLS', [220]);
          activeSocket.removeAllListeners('data');
          activeSocket.removeAllListeners('error');
          activeSocket = await upgradeToTls(activeSocket);
          buffer = '';
          attachSocketListeners(activeSocket);
          await command('EHLO vehicle-rental.local', [250]);
        }

        await command('AUTH LOGIN', [334]);
        await command(Buffer.from(user).toString('base64'), [334]);
        await command(Buffer.from(pass).toString('base64'), [235]);
        await command(`MAIL FROM:<${user}>`, [250]);
        await command(`RCPT TO:<${to}>`, [250, 251]);
        await command('DATA', [354]);

        const boundary = `----vr_mail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const safeSubject = `=?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`;
        const message = [
          `From: ${from}`,
          `To: <${to}>`,
          `Subject: ${safeSubject}`,
          `Date: ${new Date().toUTCString()}`,
          `MIME-Version: 1.0`,
          `Content-Type: multipart/alternative; boundary="${boundary}"`,
          '',
          `--${boundary}`,
          `Content-Type: text/plain; charset="UTF-8"`,
          '',
          text,
          '',
          `--${boundary}`,
          `Content-Type: text/html; charset="UTF-8"`,
          '',
          html,
          '',
          `--${boundary}--`,
          '',
          '.',
        ].join('\r\n');

        activeSocket.write(`${message}\r\n`);
        const dataResp = await readResponse();
        if (dataResp.code !== 250) throw new Error(`SMTP DATA rejected: ${dataResp.text}`);

        activeSocket.write('QUIT\r\n');
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          activeSocket.end();
          resolve({ accepted: true, response: dataResp.text });
        }
      } catch (err) {
        clearTimeout(timer);
        fail(err);
      }
    })();
  });
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function sendNotificationEmail({ to, subject, message, type = 'general', metadata = {}, actionUrl = '', actionLabel = '' }) {
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { sent: false, mode: 'skipped_invalid_email' };
  }
  if (!isSmtpConfigured()) {
    return { sent: false, mode: 'smtp_not_configured' };
  }

  const metaRows = Object.entries(metadata || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;">${escapeHtml(k)}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;font-size:13px;">${escapeHtml(v)}</td></tr>`)
    .join('');

  const safeActionUrl = actionUrl && /^https?:\/\//i.test(actionUrl) ? actionUrl : '';
  const actionHtml = safeActionUrl
    ? `<div style="margin:18px 0;"><a href="${escapeHtml(safeActionUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 22px;border-radius:8px;">${escapeHtml(actionLabel || 'Open Link')}</a></div><p style="margin:0 0 14px;font-size:12px;color:#64748b;word-break:break-all;">Or copy and paste this link: ${escapeHtml(safeActionUrl)}</p>`
    : '';

  const text = `${subject}\n\n${message}${safeActionUrl ? `\n\n${actionLabel || 'Link'}: ${safeActionUrl}` : ''}\n\n— Vehicle Rental Management System`;
  const html = `
    <div style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;background:#f5f7fb;border-radius:16px;">
      <div style="background:#ffffff;border-radius:12px;padding:24px;border:1px solid #e2e8f0;">
        <div style="font-size:13px;font-weight:700;color:#2563eb;text-decoration:none;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:6px;">Vehicle Rental Management System</div>
        <h2 style="margin:0 0 12px;font-size:18px;color:#0f172a;">${escapeHtml(subject)}</h2>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(message)}</p>
        ${actionHtml}
        ${metaRows ? `<table style="width:100%;border-collapse:collapse;margin-bottom:16px;background:#f8fafc;border-radius:8px;">${metaRows}</table>` : ''}
        <div style="font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px;">
          Automated notification (${escapeHtml(type)}). Thank you for riding with Vehicle Rental Management System.
        </div>
      </div>
    </div>
  `;

  const mailPayload = {
    host: SMTP_CONFIG.host,
    port: SMTP_CONFIG.port,
    user: SMTP_CONFIG.user,
    pass: SMTP_CONFIG.pass,
    from: `"${SMTP_CONFIG.fromName}" <${SMTP_CONFIG.user}>`,
    to,
    subject,
    text,
    html,
  };

  try {
    await sendSmtpMessage(mailPayload);
  } catch (err) {
    if (Number(mailPayload.port) === 465) {
      await sendSmtpMessage({ ...mailPayload, port: 587 });
    } else {
      throw err;
    }
  }

  return { sent: true, mode: 'smtp' };
}

module.exports = { isSmtpConfigured, sendNotificationEmail };
