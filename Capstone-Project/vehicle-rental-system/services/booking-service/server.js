'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const {
  PORTS,
  SERVICE_URLS,
  ADDONS_CATALOG,
  TAX_RATE,
  LATE_FEE_MULTIPLIER,
  FREE_MILES_PER_DAY,
  EXCESS_MILE_FEE,
} = require('../shared/config');
const { JsonStore } = require('../shared/store');
const { requireAuth, requireAdmin, requireAuthOrInternal, isInternalRequest } = require('../shared/auth');
const { Router, sendJson, sendError, createHealthPayload } = require('../shared/http');
const { serviceRequest } = require('../shared/client');

function daysBetween(pickupDate, returnDate) {
  const start = new Date(`${pickupDate}T00:00:00Z`);
  const end = new Date(`${returnDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return diff;
}

function datesOverlap(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}

function calculateQuote(vehicle, pickupDate, returnDate, addonIds = []) {
  const diff = daysBetween(pickupDate, returnDate);
  if (diff === null) return { error: 'Invalid pickup or return date format (use YYYY-MM-DD).' };
  if (diff <= 0) return { error: 'Return date must be at least 1 day after pickup date.' };

  const days = diff;
  const baseRate = Number(vehicle.dailyRate);
  const baseRental = Number((baseRate * days).toFixed(2));

  let discountPercent = 0;
  let discountLabel = '';
  if (days >= 7) {
    discountPercent = 10;
    discountLabel = 'Weekly Rental Discount (10%)';
  } else if (days >= 3) {
    discountPercent = 5;
    discountLabel = 'Multi-Day Discount (5%)';
  }
  const discountAmount = Number(((baseRental * discountPercent) / 100).toFixed(2));

  const selectedAddons = [];
  let addonsTotal = 0;
  for (const id of addonIds) {
    const item = ADDONS_CATALOG[id];
    if (item) {
      const lineTotal = Number((item.pricePerDay * days).toFixed(2));
      selectedAddons.push({ ...item, days, lineTotal });
      addonsTotal += lineTotal;
    }
  }
  addonsTotal = Number(addonsTotal.toFixed(2));

  const subtotal = Number((baseRental - discountAmount + addonsTotal).toFixed(2));
  const tax = Number((subtotal * TAX_RATE).toFixed(2));
  const deposit = Number(vehicle.deposit || 200);
  const rentalTotalWithTax = Number((subtotal + tax).toFixed(2));
  const grandTotal = Number((rentalTotalWithTax + deposit).toFixed(2));

  return {
    days,
    dailyRate: baseRate,
    baseRental,
    discountPercent,
    discountLabel,
    discountAmount,
    addons: selectedAddons,
    addonsTotal,
    subtotal,
    taxRate: TAX_RATE,
    tax,
    deposit,
    rentalTotalWithTax,
    grandTotal,
    includedMiles: days * FREE_MILES_PER_DAY,
  };
}

const ACTIVE_OCCUPYING_STATUSES = new Set(['pending_payment', 'confirmed', 'picked_up']);

const store = new JsonStore('booking-db.json', () => ({
  sequence: 1004,
  bookings: [
    {
      id: 'BK-2026-1001',
      userId: 'usr-cust-1',
      customerName: 'Alex Rivera',
      customerEmail: 'alex@driveflow.io',
      vehicleId: 'veh-102',
      vehicleName: 'Tesla Model 3 Long Range',
      vehicleCategory: 'Electric',
      plateNumber: 'DF-EV03-CA',
      pickupDate: '2026-11-10',
      returnDate: '2026-11-13',
      pickupLocation: 'Airport Terminal',
      status: 'completed',
      pricing: {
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
        includedMiles: 450,
      },
      paymentId: 'pay-seed-1',
      invoiceNumber: 'INV-2026-0001',
      pickupDetails: {
        timestamp: '2026-11-10T10:15:00.000Z',
        odometer: 8620,
        fuelLevel: '95%',
        notes: 'Clean exterior, key card handed over.',
      },
      returnDetails: {
        timestamp: '2026-11-13T09:50:00.000Z',
        odometer: 8900,
        fuelLevel: '88%',
        milesDriven: 280,
        lateDays: 0,
        lateFee: 0,
        mileageFee: 0,
        damageFee: 0,
        extraCharges: 0,
        notes: 'Returned on time in excellent condition.',
      },
      feedback: {
        rating: 5,
        comment: 'Seamless pickup and the Model 3 was spotless. Super smooth 3-day coastal drive!',
        createdAt: '2026-11-13T16:40:00.000Z',
      },
      createdAt: '2026-11-08T12:00:00.000Z',
    },
    {
      id: 'BK-2026-1002',
      userId: 'usr-cust-2',
      customerName: 'Maya Chen',
      customerEmail: 'maya@driveflow.io',
      vehicleId: 'veh-103',
      vehicleName: 'Honda CR-V Touring',
      vehicleCategory: 'SUV',
      plateNumber: 'DF-4421-CA',
      pickupDate: '2026-12-22',
      returnDate: '2026-12-26',
      pickupLocation: 'Downtown Hub',
      status: 'picked_up',
      pricing: {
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
        includedMiles: 600,
      },
      paymentId: 'pay-seed-2',
      invoiceNumber: 'INV-2026-0002',
      pickupDetails: {
        timestamp: '2026-12-22T09:30:00.000Z',
        odometer: 19300,
        fuelLevel: '100%',
        notes: 'Full tank, child seat not requested.',
      },
      returnDetails: null,
      feedback: null,
      createdAt: '2026-12-18T14:20:00.000Z',
    },
    {
      id: 'BK-2026-1003',
      userId: 'usr-cust-2',
      customerName: 'Maya Chen',
      customerEmail: 'maya@driveflow.io',
      vehicleId: 'veh-104',
      vehicleName: 'BMW 5 Series 530i',
      vehicleCategory: 'Luxury',
      plateNumber: 'DF-LUX9-CA',
      pickupDate: '2026-12-28',
      returnDate: '2026-12-31',
      pickupLocation: 'Airport Terminal',
      status: 'confirmed',
      pricing: {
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
        includedMiles: 450,
      },
      paymentId: 'pay-seed-3',
      invoiceNumber: 'INV-2026-0003',
      pickupDetails: null,
      returnDetails: null,
      feedback: null,
      createdAt: '2026-12-20T09:10:00.000Z',
    },
  ],
}));

const router = new Router();

router.get('/health', (req, res) => {
  const db = store.read();
  sendJson(res, 200, createHealthPayload('BookingService', PORTS.booking, {
    bookingsCount: db.bookings.length,
    activeCount: db.bookings.filter((b) => ACTIVE_OCCUPYING_STATUSES.has(b.status)).length,
    dependencies: ['VehicleService', 'NotificationService'],
  }));
});

router.get('/addons', (req, res) => {
  sendJson(res, 200, { addons: Object.values(ADDONS_CATALOG) });
});

router.post('/bookings/quote', async (req, res) => {
  const { vehicleId, pickupDate, returnDate, addons = [] } = req.body || {};
  if (!vehicleId || !pickupDate || !returnDate) {
    return sendError(res, 400, 'vehicleId, pickupDate, and returnDate are required.');
  }

  let vehicle = null;
  try {
    const vRes = await serviceRequest(SERVICE_URLS.vehicle, 'GET', `/vehicles/${encodeURIComponent(vehicleId)}`);
    if (!vRes.ok) return sendError(res, 404, 'Vehicle not found.');
    vehicle = vRes.data.vehicle;
  } catch (err) {
    return sendError(res, 502, `VehicleService unavailable: ${err.message}`);
  }

  const quote = calculateQuote(vehicle, pickupDate, returnDate, Array.isArray(addons) ? addons : []);
  if (quote.error) return sendError(res, 400, quote.error);

  const overlapping = store.read().bookings.some(
    (b) =>
      b.vehicleId === vehicleId &&
      ACTIVE_OCCUPYING_STATUSES.has(b.status) &&
      datesOverlap(pickupDate, returnDate, b.pickupDate, b.returnDate)
  );

  sendJson(res, 200, {
    vehicle: {
      id: vehicle.id,
      make: vehicle.make,
      model: vehicle.model,
      category: vehicle.category,
      dailyRate: vehicle.dailyRate,
      status: vehicle.status,
    },
    available: vehicle.status === 'available' && !overlapping,
    quote,
  });
});

router.get('/bookings/feedback/all', (req, res) => {
  const { vehicleId = '' } = req.query;
  let list = store.read().bookings.filter((b) => b.feedback);
  if (vehicleId) list = list.filter((b) => b.vehicleId === vehicleId);
  const feedback = list
    .map((b) => ({
      bookingId: b.id,
      vehicleId: b.vehicleId,
      vehicleName: b.vehicleName,
      customerName: b.customerName,
      rating: b.feedback.rating,
      comment: b.feedback.comment,
      createdAt: b.feedback.createdAt,
    }))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  sendJson(res, 200, { feedback });
});

router.get('/internal/occupied-vehicles', (req, res) => {
  if (!isInternalRequest(req)) return sendError(res, 403, 'Internal service endpoint.');
  const { pickupDate, returnDate } = req.query;
  if (!pickupDate || !returnDate) {
    return sendJson(res, 200, { occupiedVehicleIds: [] });
  }
  const occupied = new Set();
  for (const b of store.read().bookings) {
    if (ACTIVE_OCCUPYING_STATUSES.has(b.status) && datesOverlap(pickupDate, returnDate, b.pickupDate, b.returnDate)) {
      occupied.add(b.vehicleId);
    }
  }
  sendJson(res, 200, { occupiedVehicleIds: [...occupied] });
});

router.get('/internal/vehicles/:id/active-count', (req, res) => {
  if (!isInternalRequest(req)) return sendError(res, 403, 'Internal service endpoint.');
  const activeCount = store.read().bookings.filter(
    (b) => b.vehicleId === req.params.id && ACTIVE_OCCUPYING_STATUSES.has(b.status)
  ).length;
  sendJson(res, 200, { activeCount });
});

router.get('/internal/bookings-summary', (req, res) => {
  if (!isInternalRequest(req)) return sendError(res, 403, 'Internal service endpoint.');
  const bookings = store.read().bookings;
  const byUser = {};
  const byStatus = {};
  for (const b of bookings) {
    byStatus[b.status] = (byStatus[b.status] || 0) + 1;
    if (!byUser[b.userId]) {
      byUser[b.userId] = { total: 0, active: 0, completed: 0 };
    }
    byUser[b.userId].total += 1;
    if (ACTIVE_OCCUPYING_STATUSES.has(b.status)) byUser[b.userId].active += 1;
    if (b.status === 'completed') byUser[b.userId].completed += 1;
  }
  sendJson(res, 200, { total: bookings.length, byStatus, byUser });
});

router.get('/bookings/stats', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const bookings = store.read().bookings;
  const byStatus = {};
  const byCategory = {};
  let ratingSum = 0;
  let ratingCount = 0;

  for (const b of bookings) {
    byStatus[b.status] = (byStatus[b.status] || 0) + 1;
    byCategory[b.vehicleCategory] = (byCategory[b.vehicleCategory] || 0) + 1;
    if (b.feedback?.rating) {
      ratingSum += b.feedback.rating;
      ratingCount += 1;
    }
  }

  sendJson(res, 200, {
    totalBookings: bookings.length,
    activeRentals: bookings.filter((b) => b.status === 'picked_up').length,
    upcomingConfirmed: bookings.filter((b) => b.status === 'confirmed').length,
    pendingPayment: bookings.filter((b) => b.status === 'pending_payment').length,
    completed: bookings.filter((b) => b.status === 'completed').length,
    cancelled: bookings.filter((b) => b.status === 'cancelled').length,
    avgRating: ratingCount ? Number((ratingSum / ratingCount).toFixed(1)) : 0,
    byStatus,
    byCategory,
  });
});

router.get('/bookings', (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;

  const { status = '', search = '' } = req.query;
  let bookings = store.read().bookings;

  if (actor.role !== 'admin') {
    bookings = bookings.filter((b) => b.userId === actor.sub);
  }
  if (status && status !== 'all') {
    bookings = bookings.filter((b) => b.status === status);
  }
  if (search) {
    const q = search.toLowerCase();
    bookings = bookings.filter(
      (b) =>
        b.id.toLowerCase().includes(q) ||
        b.vehicleName.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        (b.plateNumber || '').toLowerCase().includes(q) ||
        (b.invoiceNumber || '').toLowerCase().includes(q)
    );
  }

  bookings.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  sendJson(res, 200, { bookings });
});

router.get('/bookings/:id', (req, res) => {
  const actor = requireAuthOrInternal(req, res);
  if (!actor) return;

  const booking = store.read().bookings.find((b) => b.id === req.params.id);
  if (!booking) return sendError(res, 404, 'Booking not found.');
  if (actor.role !== 'internal' && actor.role !== 'admin' && booking.userId !== actor.sub) {
    return sendError(res, 403, 'Forbidden.');
  }
  sendJson(res, 200, { booking });
});

router.post('/bookings', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;

  const { vehicleId, pickupDate, returnDate, pickupLocation = '', returnLocation = '', addons = [] } = req.body || {};
  if (!vehicleId || !pickupDate || !returnDate) {
    return sendError(res, 400, 'vehicleId, pickupDate, and returnDate are required.');
  }

  let vehicle = null;
  try {
    const vRes = await serviceRequest(SERVICE_URLS.vehicle, 'GET', `/vehicles/${encodeURIComponent(vehicleId)}`);
    if (!vRes.ok) return sendError(res, 404, 'Selected vehicle does not exist.');
    vehicle = vRes.data.vehicle;
  } catch (err) {
    return sendError(res, 502, `VehicleService unavailable: ${err.message}`);
  }

  if (vehicle.status !== 'available') {
    return sendError(res, 409, `This vehicle is currently unavailable (${vehicle.status}).`);
  }

  const quote = calculateQuote(vehicle, pickupDate, returnDate, Array.isArray(addons) ? addons : []);
  if (quote.error) return sendError(res, 400, quote.error);

  const cleanPickupLoc = String(pickupLocation || vehicle.location || 'Downtown Hub').trim();
  const cleanReturnLoc = String(returnLocation || '').trim();
  if (cleanReturnLoc && cleanReturnLoc.toLowerCase() === cleanPickupLoc.toLowerCase()) {
    return sendError(res, 400, 'Drop Hub must be different from Pickup Hub.');
  }

  const created = store.update((db) => {
    const conflict = db.bookings.some(
      (b) =>
        b.vehicleId === vehicleId &&
        ACTIVE_OCCUPYING_STATUSES.has(b.status) &&
        datesOverlap(pickupDate, returnDate, b.pickupDate, b.returnDate)
    );
    if (conflict) return 'conflict';

    const seq = db.sequence++;
    const bookingId = `BK-2026-${seq}`;
    const booking = {
      id: bookingId,
      userId: actor.sub,
      customerName: actor.fullName || actor.email,
      customerEmail: actor.email,
      vehicleId: vehicle.id,
      vehicleName: `${vehicle.make} ${vehicle.model}`,
      vehicleCategory: vehicle.category,
      plateNumber: vehicle.plateNumber,
      pickupDate,
      returnDate,
      pickupLocation: cleanPickupLoc,
      returnLocation: cleanReturnLoc || (cleanPickupLoc === 'Airport Terminal' ? 'Downtown Hub' : 'Airport Terminal'),
      status: 'pending_payment',
      pricing: quote,
      paymentId: null,
      invoiceNumber: null,
      pickupDetails: null,
      returnDetails: null,
      feedback: null,
      createdAt: new Date().toISOString(),
    };
    db.bookings.unshift(booking);
    return booking;
  });

  if (created === 'conflict') {
    return sendError(res, 409, 'This vehicle is already booked for the selected dates. Please choose different dates or another vehicle.');
  }

  try {
    await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
      body: {
        userId: actor.sub,
        recipientEmail: actor.email,
        type: 'booking_reserved',
        title: `Booking Reserved: ${created.id}`,
        message: `Your ${created.vehicleName} is reserved from ${pickupDate} to ${returnDate} (${quote.days} day${quote.days > 1 ? 's' : ''}). Pickup Hub: ${created.pickupLocation} -> Drop Hub: ${created.returnLocation}. Total payable: ₹${quote.grandTotal.toFixed(2)}.`,
        channels: ['in_app', 'email'],
        metadata: {
          bookingId: created.id,
          vehicle: created.vehicleName,
          pickupDate,
          returnDate,
          pickupHub: created.pickupLocation,
          dropHub: created.returnLocation,
          totalAmount: `₹${quote.grandTotal.toFixed(2)}`,
        },
      },
    });
  } catch (err) {
    console.warn('[BookingService] Notification warning:', err.message);
  }

  sendJson(res, 201, { booking: created });
});

router.post('/internal/bookings/:id/confirm-payment', async (req, res) => {
  if (!isInternalRequest(req)) return sendError(res, 403, 'Internal service endpoint.');
  const { paymentId, invoiceNumber } = req.body || {};

  const updated = store.update((db) => {
    const b = db.bookings.find((item) => item.id === req.params.id);
    if (!b) return null;
    if (b.status === 'cancelled') return 'cancelled';
    b.status = 'confirmed';
    b.paymentId = paymentId || b.paymentId;
    b.invoiceNumber = invoiceNumber || b.invoiceNumber;
    b.confirmedAt = new Date().toISOString();
    return b;
  });

  if (updated === 'cancelled') return sendError(res, 409, 'Booking was already cancelled.');
  if (!updated) return sendError(res, 404, 'Booking not found.');
  sendJson(res, 200, { booking: updated });
});

router.post('/bookings/:id/pickup', async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const { odometer, fuelLevel = '100%', notes = '' } = req.body || {};

  const updated = store.update((db) => {
    const b = db.bookings.find((item) => item.id === req.params.id);
    if (!b) return null;
    if (b.status !== 'confirmed') return `invalid_state:${b.status}`;
    b.status = 'picked_up';
    b.pickupDetails = {
      timestamp: new Date().toISOString(),
      odometer: Number(odometer) || 0,
      fuelLevel: String(fuelLevel),
      notes: String(notes || '').trim(),
      processedBy: admin.fullName || admin.email,
    };
    return b;
  });

  if (!updated) return sendError(res, 404, 'Booking not found.');
  if (typeof updated === 'string' && updated.startsWith('invalid_state:')) {
    return sendError(res, 409, 'Only confirmed (paid) bookings can be picked up.');
  }

  try {
    await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
      body: {
        userId: updated.userId,
        recipientEmail: updated.customerEmail,
        type: 'vehicle_pickup',
        title: `Vehicle Picked Up: ${updated.vehicleName}`,
        message: `Booking ${updated.id} has been checked out at ${updated.pickupDetails.odometer} mi (Fuel/Charge: ${updated.pickupDetails.fuelLevel}). Enjoy your drive!`,
        channels: ['in_app', 'sms'],
        metadata: { bookingId: updated.id },
      },
    });
  } catch (err) {
    console.warn('[BookingService] Notification warning:', err.message);
  }

  sendJson(res, 200, { booking: updated });
});

router.post('/bookings/:id/return', async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const { odometer, fuelLevel = '100%', lateDays = 0, damageFee = 0, notes = '' } = req.body || {};

  const updated = store.update((db) => {
    const b = db.bookings.find((item) => item.id === req.params.id);
    if (!b) return null;
    if (b.status !== 'picked_up') return `invalid_state:${b.status}`;
    const startOdo = b.pickupDetails?.odometer || 0;
    const endOdo = Math.max(startOdo, Number(odometer) || startOdo);
    const milesDriven = Math.max(0, endOdo - startOdo);
    const includedMiles = b.pricing?.includedMiles || (b.pricing?.days || 1) * FREE_MILES_PER_DAY;
    const excessMiles = Math.max(0, milesDriven - includedMiles);
    const mileageFee = Number((excessMiles * EXCESS_MILE_FEE).toFixed(2));
    const parsedLateDays = Math.max(0, Number(lateDays) || 0);
    const lateFee = Number((parsedLateDays * (b.pricing?.dailyRate || 0) * LATE_FEE_MULTIPLIER).toFixed(2));
    const parsedDamage = Math.max(0, Number(damageFee) || 0);
    const extraCharges = Number((mileageFee + lateFee + parsedDamage).toFixed(2));

    b.status = 'completed';
    b.returnDetails = {
      timestamp: new Date().toISOString(),
      odometer: endOdo,
      fuelLevel: String(fuelLevel),
      milesDriven,
      includedMiles,
      excessMiles,
      lateDays: parsedLateDays,
      lateFee,
      mileageFee,
      damageFee: parsedDamage,
      extraCharges,
      notes: String(notes || '').trim(),
      processedBy: admin.fullName || admin.email,
    };
    return b;
  });

  if (!updated) return sendError(res, 404, 'Booking not found.');
  if (typeof updated === 'string' && updated.startsWith('invalid_state:')) {
    return sendError(res, 409, 'Only picked-up bookings can be returned.');
  }

  try {
    await serviceRequest(SERVICE_URLS.vehicle, 'POST', `/internal/vehicles/${encodeURIComponent(updated.vehicleId)}/mileage`, {
      body: { mileage: updated.returnDetails.odometer },
    });
  } catch {
    // Non-blocking
  }

  try {
    const extraMsg = updated.returnDetails.extraCharges > 0
      ? ` Additional charges assessed: ₹${updated.returnDetails.extraCharges.toFixed(2)}.`
      : ' No extra charges — your refundable deposit will be released shortly.';
    await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
      body: {
        userId: updated.userId,
        recipientEmail: updated.customerEmail,
        type: 'vehicle_return',
        title: `Ride Completed & Returned: ${updated.vehicleName}`,
        message: `Thank you for completing your ride in ${updated.vehicleName} (Booking ${updated.id}). Total driven: ${updated.returnDetails.milesDriven} mi.${extraMsg} Please rate your ride with 1–5 stars!`,
        channels: ['in_app', 'email'],
        actionLabel: 'Rate Your Ride (1–5 ★)',
        actionUrl: `http://localhost:${PORTS.gateway}/?rateBooking=${encodeURIComponent(updated.id)}`,
        metadata: {
          bookingId: updated.id,
          vehicle: updated.vehicleName,
          pickupHub: updated.pickupLocation,
          dropHub: updated.returnLocation || updated.pickupLocation,
          extraCharges: `₹${Number(updated.returnDetails.extraCharges || 0).toFixed(2)}`,
        },
      },
    });
  } catch (err) {
    console.warn('[BookingService] Notification warning:', err.message);
  }

  sendJson(res, 200, { booking: updated });
});

router.post('/bookings/:id/cancel', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;

  const updated = store.update((db) => {
    const b = db.bookings.find((item) => item.id === req.params.id);
    if (!b) return null;
    if (actor.role !== 'admin' && b.userId !== actor.sub) return 'forbidden';
    if (!['pending_payment', 'confirmed'].includes(b.status)) return 'invalid_state';
    b.status = 'cancelled';
    b.cancelledAt = new Date().toISOString();
    b.cancelReason = String(req.body?.reason || 'Cancelled by user').trim();
    return b;
  });

  if (!updated) return sendError(res, 404, 'Booking not found.');
  if (updated === 'forbidden') return sendError(res, 403, 'Forbidden.');
  if (updated === 'invalid_state') return sendError(res, 409, 'Only pending or confirmed bookings can be cancelled.');

  let refundPayment = null;
  if (updated.paymentId) {
    try {
      const refRes = await serviceRequest(
        SERVICE_URLS.payment,
        'POST',
        `/internal/payments/${encodeURIComponent(updated.paymentId)}/refund`,
        { body: { reason: `Automatic refund for cancelled booking ${updated.id}` } }
      );
      if (refRes.ok && refRes.data?.payment) {
        refundPayment = refRes.data.payment;
        store.update((db) => {
          const b = db.bookings.find((item) => item.id === updated.id);
          if (b) {
            b.refundStatus = 'refunded';
            b.refundAmount = refundPayment.amount;
            b.refundedAt = refundPayment.refundedAt;
          }
        });
        updated.refundStatus = 'refunded';
        updated.refundAmount = refundPayment.amount;
        updated.refundedAt = refundPayment.refundedAt;
      }
    } catch (err) {
      console.warn('[BookingService] Refund warning:', err.message);
    }
  }

  try {
    const refundNote = refundPayment
      ? ` A full refund of ₹${Number(refundPayment.amount).toFixed(2)} has been initiated to ${refundPayment.methodDetail}.`
      : '';
    await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
      body: {
        userId: updated.userId,
        recipientEmail: updated.customerEmail,
        type: 'booking_cancelled',
        title: `Booking Cancelled: ${updated.id}`,
        message: `Your reservation for ${updated.vehicleName} (${updated.pickupDate} to ${updated.returnDate}) has been cancelled.${refundNote}`,
        channels: ['in_app', 'email'],
        metadata: {
          bookingId: updated.id,
          vehicle: updated.vehicleName,
          pickupHub: updated.pickupLocation,
          dropHub: updated.returnLocation || updated.pickupLocation,
          refunded: refundPayment ? 'Yes' : 'No',
          refundAmount: refundPayment ? `₹${Number(refundPayment.amount).toFixed(2)}` : '₹0.00',
        },
      },
    });
  } catch {
    // Non-blocking
  }

  sendJson(res, 200, { booking: updated, refund: refundPayment });
});

router.post('/bookings/:id/feedback', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;

  const { rating, comment = '' } = req.body || {};
  const numericRating = Number(rating);
  if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
    return sendError(res, 400, 'Please provide a star rating between 1 and 5.');
  }

  const updated = store.update((db) => {
    const b = db.bookings.find((item) => item.id === req.params.id);
    if (!b) return null;
    if (b.userId !== actor.sub && actor.role !== 'admin') return 'forbidden';
    if (b.status !== 'completed') return 'not_completed';
    if (b.feedback) return 'already_reviewed';
    b.feedback = {
      rating: Math.round(numericRating),
      comment: String(comment || '').trim(),
      createdAt: new Date().toISOString(),
    };
    return b;
  });

  if (!updated) return sendError(res, 404, 'Booking not found.');
  if (updated === 'forbidden') return sendError(res, 403, 'Forbidden.');
  if (updated === 'not_completed') return sendError(res, 409, 'Feedback can only be submitted after vehicle return.');
  if (updated === 'already_reviewed') return sendError(res, 409, 'Feedback has already been submitted for this booking.');

  try {
    await serviceRequest(SERVICE_URLS.vehicle, 'POST', `/internal/vehicles/${encodeURIComponent(updated.vehicleId)}/rating`, {
      body: { rating: updated.feedback.rating },
    });
  } catch {
    // Non-blocking
  }

  const starsVisual = '★'.repeat(updated.feedback.rating) + '☆'.repeat(5 - updated.feedback.rating);
  const reviewText = updated.feedback.comment || 'No written comment provided.';
  const adminFeedbackEmail = process.env.GMAIL_USER || 'ganeshchandolu9@gmail.com';

  try {
    await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
      body: {
        userId: updated.userId,
        recipientEmail: updated.customerEmail,
        type: 'trip_feedback',
        title: `Ride Feedback Received (${starsVisual}): ${updated.vehicleName}`,
        message: `Thank you for rating your completed ride in ${updated.vehicleName} (${updated.id}): ${starsVisual} (${updated.feedback.rating}/5). Review: "${reviewText}"`,
        channels: ['in_app', 'email'],
        metadata: {
          bookingId: updated.id,
          vehicle: updated.vehicleName,
          starRating: `${starsVisual} (${updated.feedback.rating}/5)`,
          comment: reviewText,
        },
      },
    });

    if (adminFeedbackEmail && adminFeedbackEmail.toLowerCase() !== String(updated.customerEmail || '').toLowerCase()) {
      await serviceRequest(SERVICE_URLS.notification, 'POST', '/notifications', {
        body: {
          userId: 'usr-admin-1',
          recipientEmail: adminFeedbackEmail,
          type: 'trip_feedback',
          title: `Customer Ride Rating ${starsVisual} — ${updated.id}`,
          message: `${updated.customerName} (${updated.customerEmail}) rated ${updated.vehicleName} ${starsVisual} (${updated.feedback.rating}/5) after completing their ride. Review: "${reviewText}"`,
          channels: ['in_app', 'email'],
          metadata: {
            bookingId: updated.id,
            customer: `${updated.customerName} (${updated.customerEmail})`,
            vehicle: updated.vehicleName,
            starRating: `${starsVisual} (${updated.feedback.rating}/5)`,
            comment: reviewText,
          },
        },
      });
    }
  } catch (err) {
    console.warn('[BookingService] Feedback notification warning:', err.message);
  }

  sendJson(res, 201, { booking: updated });
});

const server = http.createServer((req, res) => router.handle(req, res));
server.listen(PORTS.booking, '127.0.0.1', () => {
  console.log(`[BookingService] running on http://127.0.0.1:${PORTS.booking}`);
});
