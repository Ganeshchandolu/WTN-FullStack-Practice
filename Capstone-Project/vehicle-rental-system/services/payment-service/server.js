'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const { PORTS, SERVICE_URLS } = require('../shared/config');
const { JsonStore } = require('../shared/store');
const { requireAuth, requireAdmin, isInternalRequest } = require('../shared/auth');
const { Router, sendJson, sendError, createHealthPayload } = require('../shared/http');
const { serviceRequest } = require('../shared/client');

const store = new JsonStore('payment-db.json', () => ({
  invoiceSeq: 4,
  payments: [
    {
      id: 'pay-seed-1',
      transactionId: 'TXN-8F91C2A4',
      invoiceNumber: 'INV-2026-0001',
      bookingId: 'BK-2026-1001',
      userId: 'usr-cust-1',
      customerName: 'Alex Rivera',
      customerEmail: 'alex@driveflow.io',
      vehicleName: 'Tesla Model 3 Long Range',
      pickupDate: '2026-11-10',
      returnDate: '2026-11-13',
      amount: 647.82,
      currency: 'INR',
      method: 'card',
      methodDetail: 'Visa ending in 4242',
      status: 'paid',
      breakdown: {
        days: 3,
        dailyRate: 92,
        baseRental: 276,
        discountPercent: 5,
        discountLabel: 'Multi-Day Discount (5%)',
        discountAmount: 13.8,
        addons: [{ id: 'insurance', name: 'Full Coverage Insurance', pricePerDay: 18, days: 3, lineTotal: 54 }],
        addonsTotal: 54,
        subtotal: 316.2,
        taxRate: 0.1,
        tax: 31.62,
        deposit: 300,
        rentalTotalWithTax: 347.82,
        grandTotal: 647.82,
      },
      paidAt: '2026-11-08T12:04:10.000Z',
    },
    {
      id: 'pay-seed-2',
      transactionId: 'TXN-4B73E0D9',
      invoiceNumber: 'INV-2026-0002',
      bookingId: 'BK-2026-1002',
      userId: 'usr-cust-2',
      customerName: 'Maya Chen',
      customerEmail: 'maya@driveflow.io',
      vehicleName: 'Honda CR-V Touring',
      pickupDate: '2026-12-22',
      returnDate: '2026-12-26',
      amount: 636.32,
      currency: 'INR',
      method: 'upi',
      methodDetail: 'maya@okaxis',
      status: 'paid',
      breakdown: {
        days: 4,
        dailyRate: 84,
        baseRental: 336,
        discountPercent: 5,
        discountLabel: 'Multi-Day Discount (5%)',
        discountAmount: 16.8,
        addons: [{ id: 'gps', name: 'GPS Navigation', pricePerDay: 8, days: 4, lineTotal: 32 }],
        addonsTotal: 32,
        subtotal: 351.2,
        taxRate: 0.1,
        tax: 35.12,
        deposit: 250,
        rentalTotalWithTax: 386.32,
        grandTotal: 636.32,
      },
      paidAt: '2026-12-18T14:25:42.000Z',
    },
    {
      id: 'pay-seed-3',
      transactionId: 'TXN-9D20F5E1',
      invoiceNumber: 'INV-2026-0003',
      bookingId: 'BK-2026-1003',
      userId: 'usr-cust-2',
      customerName: 'Maya Chen',
      customerEmail: 'maya@driveflow.io',
      vehicleName: 'BMW 5 Series 530i',
      pickupDate: '2026-12-28',
      returnDate: '2026-12-31',
      amount: 854.58,
      currency: 'INR',
      method: 'card',
      methodDetail: 'Mastercard ending in 8810',
      status: 'paid',
      breakdown: {
        days: 3,
        dailyRate: 145,
        baseRental: 435,
        discountPercent: 5,
        discountLabel: 'Multi-Day Discount (5%)',
        discountAmount: 21.75,
        addons: [],
        addonsTotal: 0,
        subtotal: 413.25,
        taxRate: 0.1,
        tax: 41.33,
        deposit: 400,
        rentalTotalWithTax: 454.58,
        grandTotal: 854.58,
      },
      paidAt: '2026-12-20T09:16:05.000Z',
    },
  ],
}));

const router = new Router();

router.get('/health', (req, res) => {
  const db = store.read();
  const totalRevenue = db.payments
    .filter((p) => p.status === 'paid')
    .reduce((acc, p) => acc + Number(p.amount || 0), 0);
  sendJson(res, 200, createHealthPayload('PaymentService', PORTS.payment, {
    paymentsCount: db.payments.length,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    dependencies: ['BookingService', 'NotificationService'],
  }));
});

router.get('/internal/payments-summary', (req, res) => {
  if (!isInternalRequest(req)) return sendError(res, 403, 'Internal service endpoint.');
  const payments = store.read().payments;
  const spendByUser = {};
  let totalRevenue = 0;
  let totalRefunded = 0;
  for (const p of payments) {
    if (p.status === 'paid') {
      totalRevenue += Number(p.amount || 0);
      spendByUser[p.userId] = (spendByUser[p.userId] || 0) + Number(p.amount || 0);
    } else if (p.status === 'refunded') {
      totalRefunded += Number(p.amount || 0);
    }
  }
  sendJson(res, 200, {
    totalRevenue: Number(totalRevenue.toFixed(2)),
    totalRefunded: Number(totalRefunded.toFixed(2)),
    spendByUser,
  });
});

router.get('/payments', (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;

  let payments = store.read().payments;
  if (actor.role !== 'admin') {
    payments = payments.filter((p) => p.userId === actor.sub);
  }
  payments.sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt));
  sendJson(res, 200, { payments });
});

router.get('/payments/by-booking/:bookingId', (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  const payment = store.read().payments.find((p) => p.bookingId === req.params.bookingId);
  if (!payment) return sendError(res, 404, 'No payment found for this booking.');
  if (actor.role !== 'admin' && payment.userId !== actor.sub) {
    return sendError(res, 403, 'Forbidden.');
  }
  sendJson(res, 200, { payment });
});

router.get('/payments/:id', (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  const payment = store.read().payments.find((p) => p.id === req.params.id);
  if (!payment) return sendError(res, 404, 'Payment not found.');
  if (actor.role !== 'admin' && payment.userId !== actor.sub) {
    return sendError(res, 403, 'Forbidden.');
  }
  sendJson(res, 200, { payment });
});

router.get('/payments/:id/invoice', (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  const payment = store.read().payments.find((p) => p.id === req.params.id || p.invoiceNumber === req.params.id);
  if (!payment) return sendError(res, 404, 'Invoice not found.');
  if (actor.role !== 'admin' && payment.userId !== actor.sub) {
    return sendError(res, 403, 'Forbidden.');
  }

  sendJson(res, 200, {
    invoice: {
      invoiceNumber: payment.invoiceNumber,
      transactionId: payment.transactionId,
      issuedAt: payment.paidAt,
      status: payment.status,
      company: {
        name: 'DriveFlow Mobility Inc.',
        address: '500 Market St, Suite 1200, San Francisco, CA 94105',
        email: 'billing@driveflow.io',
        phone: '+1 (800) 555-0199',
        taxId: 'EIN 84-2093812',
      },
      customer: {
        id: payment.userId,
        name: payment.customerName,
        email: payment.customerEmail,
      },
      booking: {
        id: payment.bookingId,
        vehicleName: payment.vehicleName,
        pickupDate: payment.pickupDate,
        returnDate: payment.returnDate,
      },
      paymentMethod: payment.methodDetail,
      breakdown: payment.breakdown,
      amountPaid: payment.amount,
      currency: payment.currency,
    },
  });
});

router.post('/payments', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;

  const { bookingId, method = 'card', cardNumber = '', upiId = '', bankName = '', walletName = '' } = req.body || {};
  if (!bookingId) return sendError(res, 400, 'bookingId is required.');

  const existing = store.read().payments.find((p) => p.bookingId === bookingId && p.status === 'paid');
  if (existing) {
    return sendError(res, 409, 'This booking has already been paid.');
  }

  let booking = null;
  try {
    const bRes = await serviceRequest(SERVICE_URLS.booking, 'GET', `/bookings/${encodeURIComponent(bookingId)}`);
    if (!bRes.ok) return sendError(res, 404, 'Booking not found.');
    booking = bRes.data.booking;
  } catch (err) {
    return sendError(res, 502, `BookingService unavailable: ${err.message}`);
  }

  if (actor.role !== 'admin' && booking.userId !== actor.sub) {
    return sendError(res, 403, 'You can only pay for your own bookings.');
  }
  if (booking.status === 'cancelled') {
    return sendError(res, 409, 'Cannot pay for a cancelled booking.');
  }

  let methodDetail = 'Card ending in 4242';
  if (method === 'card') {
    const digits = String(cardNumber || '').replace(/\D/g, '');
    const last4 = digits.length >= 4 ? digits.slice(-4) : '4242';
    const network = digits.startsWith('5') ? 'Mastercard' : (digits.startsWith('3') ? 'Amex' : 'Visa');
    methodDetail = `${network} ending in ${last4}`;
  } else if (method === 'upi') {
    methodDetail = String(upiId || 'customer@upi').trim();
  } else if (method === 'net_banking') {
    methodDetail = `${String(bankName || 'Chase Bank').trim()} Net Banking`;
  } else if (method === 'wallet') {
    methodDetail = `${String(walletName || 'Apple Pay').trim()} Wallet`;
  } else {
    return sendError(res, 400, 'Unsupported payment method.');
  }

  const payment = store.update((db) => {
    const seq = String(db.invoiceSeq++).padStart(4, '0');
    const record = {
      id: `pay-${crypto.randomUUID().slice(0, 8)}`,
      transactionId: `TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      invoiceNumber: `INV-2026-${seq}`,
      bookingId: booking.id,
      userId: booking.userId,
      customerName: booking.customerName,
      customerEmail: booking.customerEmail,
      vehicleName: booking.vehicleName,
      pickupDate: booking.pickupDate,
      returnDate: booking.returnDate,
      amount: Number(booking.pricing.grandTotal.toFixed(2)),
      currency: 'INR',
      method,
      methodDetail,
      status: 'paid',
      breakdown: booking.pricing,
      paidAt: new Date().toISOString(),
    };
    db.payments.unshift(record);
    return record;
  });

  // Notify BookingService to mark booking confirmed
  try {
    await serviceRequest(SERVICE_URLS.booking, 'POST', `/internal/bookings/${encodeURIComponent(booking.id)}/confirm-payment`, {
      body: { paymentId: payment.id, invoiceNumber: payment.invoiceNumber },
    });
  } catch (err) {
    console.warn('[PaymentService] Could not confirm booking:', err.message);
  }

  // Trigger Confirmation Notification (Email + SMS + In-App)
  try {
    await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
      body: {
        userId: booking.userId,
        recipientEmail: booking.customerEmail,
        type: 'payment_confirmed',
        title: `Booking Confirmed! Invoice ${payment.invoiceNumber}`,
        message: `Payment of ₹${payment.amount.toFixed(2)} received via ${payment.methodDetail}. Your ${booking.vehicleName} is confirmed for ${booking.pickupDate} to ${booking.returnDate} (${booking.pricing.days} day${booking.pricing.days > 1 ? 's' : ''}). Pickup Hub: ${booking.pickupLocation} -> Drop Hub: ${booking.returnLocation || booking.pickupLocation}.`,
        channels: ['in_app', 'email', 'sms'],
        metadata: {
          bookingId: booking.id,
          paymentId: payment.id,
          invoiceNumber: payment.invoiceNumber,
          transactionId: payment.transactionId,
          amount: payment.amount,
        },
      },
    });
  } catch (err) {
    console.warn('[PaymentService] Notification warning:', err.message);
  }

  sendJson(res, 201, { payment });
});

async function processRefund(paymentId, reason) {
  const updated = store.update((db) => {
    const p = db.payments.find((item) => item.id === paymentId);
    if (!p) return null;
    if (p.status === 'refunded') return 'already_refunded';
    p.status = 'refunded';
    p.refundedAt = new Date().toISOString();
    p.refundReason = String(reason || 'Refund processed').trim();
    return p;
  });

  if (!updated || updated === 'already_refunded') return updated;

  try {
    await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
      body: {
        userId: updated.userId,
        recipientEmail: updated.customerEmail,
        type: 'payment_refunded',
        title: `Refund Issued: ${updated.invoiceNumber}`,
        message: `A refund of ₹${updated.amount.toFixed(2)} for booking ${updated.bookingId} (${updated.vehicleName}) has been initiated to ${updated.methodDetail}.`,
        channels: ['in_app', 'email'],
        metadata: { paymentId: updated.id, bookingId: updated.bookingId, amount: updated.amount },
      },
    });
  } catch {
    // Non-blocking
  }

  return updated;
}

router.post('/payments/:id/refund', async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const updated = await processRefund(req.params.id, req.body?.reason || 'Refund processed by administrator');
  if (!updated) return sendError(res, 404, 'Payment not found.');
  if (updated === 'already_refunded') return sendError(res, 409, 'Payment is already refunded.');
  sendJson(res, 200, { payment: updated });
});

router.post('/internal/payments/:id/refund', async (req, res) => {
  if (!isInternalRequest(req)) return sendError(res, 403, 'Internal service endpoint.');
  const updated = await processRefund(req.params.id, req.body?.reason || 'Automatic refund on booking cancellation');
  if (!updated) return sendError(res, 404, 'Payment not found.');
  if (updated === 'already_refunded') return sendError(res, 409, 'Payment is already refunded.');
  sendJson(res, 200, { payment: updated });
});

const server = http.createServer((req, res) => router.handle(req, res));
server.listen(PORTS.payment, '127.0.0.1', () => {
  console.log(`[PaymentService] running on http://127.0.0.1:${PORTS.payment}`);
});
