'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const { PORTS } = require('../shared/config');
const { JsonStore } = require('../shared/store');
const { requireAuth, isInternalRequest } = require('../shared/auth');
const { Router, sendJson, sendError, createHealthPayload } = require('../shared/http');
const { isSmtpConfigured, sendNotificationEmail } = require('../shared/mailer');

const store = new JsonStore('notification-db.json', () => ({
  notifications: [
    {
      id: 'ntf-seed-1',
      userId: 'usr-cust-1',
      recipientEmail: 'alex@driveflow.io',
      type: 'payment_confirmed',
      title: 'Booking Confirmed! Invoice INV-2026-0001',
      message: 'Payment of $647.82 received via Visa ending in 4242. Your Tesla Model 3 Long Range is confirmed for 2026-11-10 to 2026-11-13 (3 days). Pickup location: Airport Terminal.',
      channels: ['in_app', 'email', 'sms'],
      read: true,
      metadata: { bookingId: 'BK-2026-1001', invoiceNumber: 'INV-2026-0001', amount: 647.82 },
      createdAt: '2026-11-08T12:04:11.000Z',
    },
    {
      id: 'ntf-seed-2',
      userId: 'usr-cust-1',
      recipientEmail: 'alex@driveflow.io',
      type: 'vehicle_return',
      title: 'Vehicle Returned: Tesla Model 3 Long Range',
      message: 'Thank you for returning Tesla Model 3 Long Range (Booking BK-2026-1001). Total driven: 280 mi. No extra charges — your refundable deposit will be released shortly.',
      channels: ['in_app', 'email'],
      read: false,
      metadata: { bookingId: 'BK-2026-1001', extraCharges: 0 },
      createdAt: '2026-11-13T09:50:12.000Z',
    },
    {
      id: 'ntf-seed-3',
      userId: 'usr-cust-2',
      recipientEmail: 'maya@driveflow.io',
      type: 'vehicle_pickup',
      title: 'Vehicle Picked Up: Honda CR-V Touring',
      message: 'Booking BK-2026-1002 has been checked out at 19300 mi (Fuel/Charge: 100%). Enjoy your drive!',
      channels: ['in_app', 'sms'],
      read: false,
      metadata: { bookingId: 'BK-2026-1002' },
      createdAt: '2026-12-22T09:30:05.000Z',
    },
  ],
}));

const router = new Router();

router.get('/health', (req, res) => {
  const db = store.read();
  sendJson(res, 200, createHealthPayload('NotificationService', PORTS.notification, {
    notificationsCount: db.notifications.length,
    unreadCount: db.notifications.filter((n) => !n.read).length,
    emailSmtpConfigured: isSmtpConfigured(),
  }));
});

router.get('/notifications/unread-count', (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  const list = store.read().notifications;
  const unreadCount = actor.role === 'admin'
    ? list.filter((n) => !n.read).length
    : list.filter((n) => n.userId === actor.sub && !n.read).length;
  sendJson(res, 200, { unreadCount });
});

router.get('/notifications', (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;

  const { unreadOnly = '', type = '' } = req.query;
  let list = store.read().notifications;
  if (actor.role !== 'admin') {
    list = list.filter((n) => n.userId === actor.sub);
  }
  if (unreadOnly === 'true') list = list.filter((n) => !n.read);
  if (type && type !== 'all') list = list.filter((n) => n.type === type);

  list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  sendJson(res, 200, { notifications: list });
});

router.post('/notifications', async (req, res) => {
  if (!isInternalRequest(req)) {
    const actor = requireAuth(req, res);
    if (!actor) return;
    if (actor.role !== 'admin') {
      return sendError(res, 403, 'Only internal services or admins can dispatch notifications.');
    }
  }

  const { userId, recipientEmail = '', type = 'general', title, message, channels = ['in_app'], metadata = {}, actionUrl = '', actionLabel = '' } = req.body || {};
  if (!userId || !title || !message) {
    return sendError(res, 400, 'userId, title, and message are required.');
  }

  const cleanChannels = Array.isArray(channels) && channels.length ? channels : ['in_app'];
  const shouldEmail = cleanChannels.includes('email') && Boolean(recipientEmail);
  const smtpReady = shouldEmail && isSmtpConfigured();

  const notification = {
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    recipientEmail,
    type,
    title: String(title).trim(),
    message: String(message).trim(),
    channels: cleanChannels,
    read: false,
    deliveryStatus: 'delivered',
    emailDelivery: shouldEmail
      ? { sent: false, mode: smtpReady ? 'queued' : 'smtp_not_configured' }
      : { sent: false, mode: 'not_requested' },
    metadata: metadata || {},
    createdAt: new Date().toISOString(),
  };

  store.update((db) => {
    db.notifications.unshift(notification);
  });

  if (smtpReady) {
    sendNotificationEmail({
      to: recipientEmail,
      subject: notification.title,
      message: notification.message,
      type,
      metadata: notification.metadata,
      actionUrl,
      actionLabel,
    }).then((result) => {
      console.log(`[NotificationService] Email sent (${result.mode}) -> ${recipientEmail}: ${notification.title}`);
    }).catch((err) => {
      console.warn(`[NotificationService] SMTP email failed for ${recipientEmail}:`, err.message);
    });
  }

  console.log(`[NotificationService] Dispatched [${notification.channels.join(', ')}] (email: ${notification.emailDelivery.mode}) -> ${recipientEmail || userId}: ${notification.title}`);
  sendJson(res, 201, { notification });
});

router.post('/notifications/enquiry', async (req, res) => {
  const { name = '', city = '', email = '', phone = '', message = '' } = req.body || {};
  const cleanName = String(name).trim();
  const cleanCity = String(city).trim();
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanPhone = String(phone).trim();
  const cleanMsg = String(message).trim();

  if (cleanName.length < 2) return sendError(res, 400, 'Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return sendError(res, 400, 'Please enter a valid email address.');
  if (cleanPhone.replace(/\D/g, '').length < 7) return sendError(res, 400, 'Please enter a valid phone number.');

  const enquiryId = `ENQ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const summaryText = cleanMsg || `Enquiry from ${cleanName} (${cleanCity || 'India'}) — Phone: +91 ${cleanPhone}`;
  const smtpReady = isSmtpConfigured();

  const record = {
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    userId: 'usr-admin-1',
    recipientEmail: cleanEmail,
    type: 'customer_enquiry',
    title: `New Enquiry ${enquiryId} from ${cleanName}`,
    message: `${summaryText} (Email: ${cleanEmail}, Phone: +91 ${cleanPhone})`,
    channels: ['in_app', 'email'],
    read: false,
    deliveryStatus: 'delivered',
    emailDelivery: { sent: false, mode: smtpReady ? 'queued' : 'smtp_not_configured' },
    metadata: { enquiryId, name: cleanName, city: cleanCity, email: cleanEmail, phone: `+91 ${cleanPhone}` },
    createdAt: new Date().toISOString(),
  };

  store.update((db) => {
    db.notifications.unshift(record);
  });

  // Respond immediately so the API Gateway never times out waiting for SMTP
  sendJson(res, 201, { enquiryId, emailQueued: smtpReady, emailSent: smtpReady, notification: record });

  if (smtpReady) {
    sendNotificationEmail({
      to: cleanEmail,
      subject: `Enquiry Received (${enquiryId}) — Vehicle Rental Management System`,
      message: `Hi ${cleanName}, thank you for contacting Vehicle Rental Management System. Our support team will reach out to you shortly.`,
      type: 'customer_enquiry',
      metadata: {
        enquiryId,
        name: cleanName,
        city: cleanCity || '—',
        phone: `+91 ${cleanPhone}`,
        message: summaryText,
      },
    })
      .then((emailDelivery) => {
        store.update((db) => {
          const item = db.notifications.find((n) => n.id === record.id);
          if (item) item.emailDelivery = emailDelivery;
        });
        console.log(`[NotificationService] Enquiry email (${enquiryId}) -> ${cleanEmail}: ${emailDelivery.mode}`);
      })
      .catch((err) => {
        store.update((db) => {
          const item = db.notifications.find((n) => n.id === record.id);
          if (item) item.emailDelivery = { sent: false, mode: 'smtp_error', error: err.message };
        });
        console.warn(`[NotificationService] Enquiry email failed (${enquiryId}):`, err.message);
      });
  }
});

router.patch('/notifications/read-all', (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  let updatedCount = 0;
  store.update((db) => {
    for (const n of db.notifications) {
      if (!n.read && (actor.role === 'admin' || n.userId === actor.sub)) {
        n.read = true;
        updatedCount += 1;
      }
    }
  });
  sendJson(res, 200, { updatedCount });
});

router.patch('/notifications/:id/read', (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;

  const updated = store.update((db) => {
    const n = db.notifications.find((item) => item.id === req.params.id);
    if (!n) return null;
    if (actor.role !== 'admin' && n.userId !== actor.sub) return 'forbidden';
    n.read = true;
    return n;
  });

  if (!updated) return sendError(res, 404, 'Notification not found.');
  if (updated === 'forbidden') return sendError(res, 403, 'Forbidden.');
  sendJson(res, 200, { notification: updated });
});

const server = http.createServer((req, res) => router.handle(req, res));
server.listen(PORTS.notification, '127.0.0.1', () => {
  console.log(`[NotificationService] running on http://127.0.0.1:${PORTS.notification}`);
});
