'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');

// Minimal zero-dependency .env loader (does not override existing process.env vars)
function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(ROOT_DIR, '.env'));

const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT_DIR, 'data');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const PORTS = {
  gateway: Number(process.env.GATEWAY_PORT || 4000),
  auth: Number(process.env.AUTH_PORT || 4001),
  user: Number(process.env.USER_PORT || 4002),
  vehicle: Number(process.env.VEHICLE_PORT || 4003),
  booking: Number(process.env.BOOKING_PORT || 4004),
  payment: Number(process.env.PAYMENT_PORT || 4005),
  notification: Number(process.env.NOTIFICATION_PORT || 4006),
};

const SERVICE_URLS = {
  auth: process.env.AUTH_URL || `http://127.0.0.1:${PORTS.auth}`,
  user: process.env.USER_URL || `http://127.0.0.1:${PORTS.user}`,
  vehicle: process.env.VEHICLE_URL || `http://127.0.0.1:${PORTS.vehicle}`,
  booking: process.env.BOOKING_URL || `http://127.0.0.1:${PORTS.booking}`,
  payment: process.env.PAYMENT_URL || `http://127.0.0.1:${PORTS.payment}`,
  notification: process.env.NOTIFICATION_URL || `http://127.0.0.1:${PORTS.notification}`,
};

const JWT_SECRET = process.env.JWT_SECRET || 'driveflow-dev-jwt-secret-key-2026-change-in-prod';
const INTERNAL_KEY = process.env.INTERNAL_KEY || 'driveflow-internal-service-key-2026';

const SUPABASE_CONFIG = {
  url: String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, ''),
  anonKey: String(process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim(),
};

const SMTP_CONFIG = {
  host: String(process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
  port: Number(process.env.SMTP_PORT || 587),
  user: String(process.env.GMAIL_USER || process.env.SMTP_USER || '').trim(),
  pass: String(process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '').replace(/\s+/g, ''),
  fromName: String(process.env.SMTP_FROM_NAME || 'Vehicle Rental Management System').trim(),
};

const SMS_CONFIG = {
  twilioSid: String(process.env.TWILIO_ACCOUNT_SID || '').trim(),
  twilioToken: String(process.env.TWILIO_AUTH_TOKEN || '').trim(),
  twilioFrom: String(process.env.TWILIO_PHONE_NUMBER || '').trim(),
  fast2smsKey: String(process.env.FAST2SMS_API_KEY || '').trim(),
};

const ADDONS_CATALOG = {
  insurance: { id: 'insurance', name: 'Full Coverage Insurance', pricePerDay: 18, description: 'Zero-deductible collision & theft protection' },
  gps: { id: 'gps', name: 'GPS Navigation', pricePerDay: 8, description: 'Dedicated turn-by-turn navigation with live traffic' },
  childSeat: { id: 'childSeat', name: 'Child Safety Seat', pricePerDay: 10, description: 'ISOFIX-certified infant or booster seat' },
  extraDriver: { id: 'extraDriver', name: 'Additional Driver', pricePerDay: 12, description: 'Authorize a second licensed driver on this trip' },
};

const TAX_RATE = 0.10; // 10% tax
const LATE_FEE_MULTIPLIER = 1.5; // 1.5x daily rate per late day
const FREE_MILES_PER_DAY = 150;
const EXCESS_MILE_FEE = 0.35;

module.exports = {
  ROOT_DIR,
  DATA_DIR,
  PUBLIC_DIR,
  PORTS,
  SERVICE_URLS,
  JWT_SECRET,
  INTERNAL_KEY,
  SUPABASE_CONFIG,
  SMTP_CONFIG,
  SMS_CONFIG,
  ADDONS_CATALOG,
  TAX_RATE,
  LATE_FEE_MULTIPLIER,
  FREE_MILES_PER_DAY,
  EXCESS_MILE_FEE,
};
