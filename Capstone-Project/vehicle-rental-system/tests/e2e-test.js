'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const BASE_URL = 'http://127.0.0.1:4000';
const TMP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'driveflow-test-'));

async function api(route, { method = 'GET', token = '', body } = {}) {
  const res = await fetch(`${BASE_URL}${route}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, ok: res.ok, data };
}

async function waitForHealth(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await api('/api/health');
      if (r.status === 200 && r.data?.overallStatus === 'healthy') return r;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for all microservices to become healthy.');
}

async function run() {
  console.log('Starting DriveFlow microservices with isolated test DB:', TMP_DATA);
  const child = spawn(process.execPath, [path.resolve(__dirname, '..', 'start.js')], {
    env: { ...process.env, DATA_DIR: TMP_DATA },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  child.stdout.on('data', (d) => { stdout += d.toString(); });
  child.stderr.on('data', (d) => { process.stderr.write(d); });

  try {
    // 1. Health check across all 6 microservices
    const health = await waitForHealth();
    assert.equal(health.data.services.length, 6, 'Expected 6 microservices');
    assert.equal(health.data.overallStatus, 'healthy');
    console.log('✔ All 6 microservices + API Gateway are healthy');

    // 2. Security boundary: gateway must block /internal/* routes
    const internalAttempt = await api('/api/bookings/internal/occupied-vehicles');
    assert.equal(internalAttempt.status, 403, 'Gateway must block internal endpoints');
    console.log('✔ API Gateway blocks external access to /internal/* endpoints');

    // 3. Static frontend served properly
    const htmlRes = await fetch(`${BASE_URL}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('DriveFlow'), 'HTML must contain DriveFlow branding');
    console.log('✔ Frontend SPA loads cleanly at http://localhost:4000/');

    // 4. Module 1: Customer Registration & Login
    const reg = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Samira Patel',
        email: 'samira@example.com',
        password: 'Password@123',
        phone: '+1 (555) 777-1212',
        driverLicense: 'DL-TX-900123',
        address: '400 Congress Ave, Austin, TX',
      },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.data.token);
    const customerToken = reg.data.token;
    const customerId = reg.data.user.id;

    const login = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'samira@example.com', password: 'Password@123' },
    });
    assert.equal(login.status, 200);
    assert.ok(login.data.token);

    const adminLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@driveflow.io', password: 'Admin@123' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.token;
    console.log('✔ Module 1: Customer registration, login, and admin auth verified');

    // 5. Module 2: Admin Vehicle Management (Add, Update, View, Delete)
    const custCreateVeh = await api('/api/vehicles', {
      method: 'POST',
      token: customerToken,
      body: { make: 'Test', model: 'Unauthorized', category: 'Sedan', plateNumber: 'NO-PE', dailyRate: 50 },
    });
    assert.equal(custCreateVeh.status, 403, 'Customer must not add vehicles');

    const addedVeh = await api('/api/vehicles', {
      method: 'POST',
      token: adminToken,
      body: {
        make: 'Mazda',
        model: 'CX-5 Turbo',
        year: 2025,
        category: 'SUV',
        plateNumber: 'DF-TEST-99',
        transmission: 'Automatic',
        fuelType: 'Petrol',
        seats: 5,
        dailyRate: 80,
        deposit: 250,
        location: 'Downtown Hub',
        mileage: 4000,
      },
    });
    assert.equal(addedVeh.status, 201);
    const newVehId = addedVeh.data.vehicle.id;

    const updatedVeh = await api(`/api/vehicles/${newVehId}`, {
      method: 'PUT',
      token: adminToken,
      body: { dailyRate: 85 },
    });
    assert.equal(updatedVeh.status, 200);
    assert.equal(updatedVeh.data.vehicle.dailyRate, 85);
    console.log('✔ Module 2: Vehicle CRUD + RBAC verified');

    // 6. CASE STUDY SCENARIO + Modules 3, 4, 5, 6
    // Search available car for 3 days
    const pickupDate = '2027-01-10';
    const returnDate = '2027-01-13';
    const search = await api(`/api/vehicles?pickupDate=${pickupDate}&returnDate=${returnDate}&onlyAvailable=true&category=Sedan`);
    assert.equal(search.status, 200);
    assert.ok(search.data.vehicles.length >= 1, 'Should find at least one available Sedan');
    const chosenCar = search.data.vehicles[0];

    // Check pricing quote (3 days -> 5% multi-day discount)
    const quoteRes = await api('/api/bookings/quote', {
      method: 'POST',
      body: { vehicleId: chosenCar.id, pickupDate, returnDate, addons: ['insurance'] },
    });
    assert.equal(quoteRes.status, 200);
    assert.equal(quoteRes.data.quote.days, 3);
    assert.equal(quoteRes.data.quote.discountPercent, 5);
    assert.equal(quoteRes.data.available, true);

    // Book it
    const bookRes = await api('/api/bookings', {
      method: 'POST',
      token: customerToken,
      body: { vehicleId: chosenCar.id, pickupDate, returnDate, addons: ['insurance'] },
    });
    assert.equal(bookRes.status, 201);
    const bookingId = bookRes.data.booking.id;
    assert.equal(bookRes.data.booking.status, 'pending_payment');

    // Double-booking prevention check
    const doubleBook = await api('/api/bookings', {
      method: 'POST',
      token: customerToken,
      body: { vehicleId: chosenCar.id, pickupDate, returnDate },
    });
    assert.equal(doubleBook.status, 409, 'Overlapping booking must be rejected');

    // Make payment & generate invoice
    const payRes = await api('/api/payments', {
      method: 'POST',
      token: customerToken,
      body: { bookingId, method: 'card', cardNumber: '4532 1111 2222 4242' },
    });
    assert.equal(payRes.status, 201);
    assert.ok(payRes.data.payment.invoiceNumber.startsWith('INV-2026-'));
    const paymentId = payRes.data.payment.id;

    // Fetch invoice
    const invRes = await api(`/api/payments/${paymentId}/invoice`, { token: customerToken });
    assert.equal(invRes.status, 200);
    assert.equal(invRes.data.invoice.booking.id, bookingId);

    // Verify booking transitioned to confirmed
    const bkCheck = await api(`/api/bookings/${bookingId}`, { token: customerToken });
    assert.equal(bkCheck.data.booking.status, 'confirmed');

    // Verify confirmation notification arrived
    const notifRes = await api('/api/notifications', { token: customerToken });
    assert.equal(notifRes.status, 200);
    const confirmNotif = notifRes.data.notifications.find((n) => n.type === 'payment_confirmed' && n.metadata?.bookingId === bookingId);
    assert.ok(confirmNotif, 'Customer must receive confirmation notification after payment');
    console.log('✔ Case Study (3-day search → price quote → reserve → pay → invoice → confirm notification) verified');

    // 7. Module 7: Pickup & Return Management
    const pickupRes = await api(`/api/bookings/${bookingId}/pickup`, {
      method: 'POST',
      token: adminToken,
      body: { odometer: 12450, fuelLevel: '100%', notes: 'All good' },
    });
    assert.equal(pickupRes.status, 200);
    assert.equal(pickupRes.data.booking.status, 'picked_up');

    const returnRes = await api(`/api/bookings/${bookingId}/return`, {
      method: 'POST',
      token: adminToken,
      body: { odometer: 12700, fuelLevel: '92%', lateDays: 0, damageFee: 0, notes: 'Clean return' },
    });
    assert.equal(returnRes.status, 200);
    assert.equal(returnRes.data.booking.status, 'completed');
    assert.equal(returnRes.data.booking.returnDetails.milesDriven, 250);
    assert.equal(returnRes.data.booking.returnDetails.extraCharges, 0);
    console.log('✔ Module 7: Vehicle pickup & return lifecycle verified');

    // 8. Module 8: Booking History & Feedback
    const fbRes = await api(`/api/bookings/${bookingId}/feedback`, {
      method: 'POST',
      token: customerToken,
      body: { rating: 5, comment: 'Smooth 3-day trip, great service!' },
    });
    assert.equal(fbRes.status, 201);
    assert.equal(fbRes.data.booking.feedback.rating, 5);

    const vehAfterFb = await api(`/api/vehicles/${chosenCar.id}`);
    assert.ok(vehAfterFb.data.reviews.some((r) => r.bookingId === bookingId), 'Review should appear on vehicle page');

    // Cleanup newly added vehicle (no active bookings)
    const delVeh = await api(`/api/vehicles/${newVehId}`, { method: 'DELETE', token: adminToken });
    assert.equal(delVeh.status, 200);

    // User profile summary check
    const sumRes = await api(`/api/users/${customerId}/summary`, { token: customerToken });
    assert.equal(sumRes.status, 200);
    assert.equal(sumRes.data.stats.total, 1);
    assert.equal(sumRes.data.stats.completed, 1);
    console.log('✔ Module 8: Booking history, feedback, vehicle reviews, and user summary verified');

    console.log('\n🎉 ALL E2E TESTS PASSED SUCCESSFULLY!');
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 400));
    fs.rmSync(TMP_DATA, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('\n✖ E2E TEST FAILED:', err);
  process.exit(1);
});
