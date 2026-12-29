'use strict';

const { SMS_CONFIG } = require('./config');

function isTwilioConfigured() {
  return Boolean(SMS_CONFIG.twilioSid && SMS_CONFIG.twilioToken && SMS_CONFIG.twilioFrom);
}

function isFast2SmsConfigured() {
  return Boolean(SMS_CONFIG.fast2smsKey);
}

function isDirectSmsConfigured() {
  return isTwilioConfigured() || isFast2SmsConfigured();
}

async function sendDirectSmsOtp({ phone, code }) {
  if (isTwilioConfigured()) {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(SMS_CONFIG.twilioSid)}/Messages.json`;
    const auth = Buffer.from(`${SMS_CONFIG.twilioSid}:${SMS_CONFIG.twilioToken}`).toString('base64');
    const body = new URLSearchParams({
      To: phone,
      From: SMS_CONFIG.twilioFrom,
      Body: `Your Vehicle Rental verification OTP is ${code}. Valid for 5 minutes.`,
    });

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || `Twilio SMS failed (${res.status})`);
    }
    return { sent: true, provider: 'twilio', sid: data.sid };
  }

  if (isFast2SmsConfigured()) {
    const localIndianNumber = String(phone).replace(/^\+91/, '').replace(/\D/g, '');
    const callFast2Sms = async (payload) => {
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: SMS_CONFIG.fast2smsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      const errMsg = Array.isArray(data?.message) ? data.message[0] : data?.message;
      return { ok: res.ok && data?.return !== false, status: res.status, data, errMsg };
    };

    let attempt = await callFast2Sms({
      route: 'otp',
      variables_values: String(code),
      numbers: localIndianNumber,
    });

    if (!attempt.ok && attempt.data?.status_code === 996) {
      attempt = await callFast2Sms({
        route: 'q',
        message: `Your Vehicle Rental verification OTP is ${code}. Valid for 5 minutes.`,
        numbers: localIndianNumber,
      });
    }

    if (!attempt.ok) {
      throw new Error(attempt.errMsg || `Fast2SMS failed (${attempt.status})`);
    }
    return { sent: true, provider: 'fast2sms', requestId: attempt.data.request_id };
  }

  throw new Error('No direct SMS provider configured.');
}

module.exports = {
  isTwilioConfigured,
  isFast2SmsConfigured,
  isDirectSmsConfigured,
  sendDirectSmsOtp,
};
