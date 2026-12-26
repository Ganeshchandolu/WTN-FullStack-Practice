'use strict';

const http = require('node:http');
const { PORTS, SERVICE_URLS } = require('../shared/config');
const { JsonStore } = require('../shared/store');
const { requireAuth, requireAdmin, requireAuthOrInternal, isInternalRequest } = require('../shared/auth');
const { Router, sendJson, sendError, createHealthPayload } = require('../shared/http');
const { serviceRequest } = require('../shared/client');

const store = new JsonStore('user-db.json', () => ({
  users: [
    {
      id: 'usr-admin-1',
      fullName: 'Elena Vance',
      email: 'admin@driveflow.io',
      phone: '+1 (555) 204-8890',
      driverLicense: 'DL-CA-994012',
      address: '500 Market St, Suite 1200, San Francisco, CA',
      role: 'admin',
      status: 'active',
      createdAt: '2026-01-10T09:00:00.000Z',
    },
    {
      id: 'usr-cust-1',
      fullName: 'Alex Rivera',
      email: 'alex@driveflow.io',
      phone: '+1 (555) 391-4420',
      driverLicense: 'DL-CA-782190',
      address: '742 Valencia St, San Francisco, CA',
      role: 'customer',
      status: 'active',
      createdAt: '2026-02-14T11:30:00.000Z',
    },
    {
      id: 'usr-cust-2',
      fullName: 'Maya Chen',
      email: 'maya@driveflow.io',
      phone: '+1 (555) 608-1934',
      driverLicense: 'DL-NY-551827',
      address: '128 Mercer St, New York, NY',
      role: 'customer',
      status: 'active',
      createdAt: '2026-03-02T15:15:00.000Z',
    },
  ],
}));

const router = new Router();

router.get('/health', (req, res) => {
  const db = store.read();
  sendJson(res, 200, createHealthPayload('UserService', PORTS.user, {
    usersCount: db.users.length,
    customersCount: db.users.filter((u) => u.role === 'customer').length,
  }));
});

router.get('/users', async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const { search = '', role = '' } = req.query;
  let users = store.read().users;

  if (role) users = users.filter((u) => u.role === role);
  if (search) {
    const q = search.toLowerCase();
    users = users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.driverLicense || '').toLowerCase().includes(q)
    );
  }

  let bookingsByUser = {};
  let spendByUser = {};
  try {
    const [bRes, pRes] = await Promise.all([
      serviceRequest(SERVICE_URLS.booking, 'GET', '/internal/bookings-summary'),
      serviceRequest(SERVICE_URLS.payment, 'GET', '/internal/payments-summary'),
    ]);
    if (bRes.ok && bRes.data?.byUser) bookingsByUser = bRes.data.byUser;
    if (pRes.ok && pRes.data?.spendByUser) spendByUser = pRes.data.spendByUser;
  } catch {
    // Optional enrichment
  }

  const enriched = users.map((u) => ({
    ...u,
    totalBookings: bookingsByUser[u.id]?.total || 0,
    activeBookings: bookingsByUser[u.id]?.active || 0,
    totalSpent: Number((spendByUser[u.id] || 0).toFixed(2)),
  }));

  sendJson(res, 200, { users: enriched });
});

router.post('/users', (req, res) => {
  if (!isInternalRequest(req)) {
    return sendError(res, 403, 'Internal service endpoint.');
  }

  const { id, fullName, email, phone = '', driverLicense = '', address = '', role = 'customer', status = 'active', createdAt } = req.body || {};
  if (!id || !email) return sendError(res, 400, 'id and email are required.');

  const user = store.update((db) => {
    const existingIdx = db.users.findIndex((u) => u.id === id);
    const record = {
      id,
      fullName: String(fullName || '').trim(),
      email: String(email).trim().toLowerCase(),
      phone: String(phone || '').trim(),
      driverLicense: String(driverLicense || '').trim(),
      address: String(address || '').trim(),
      role: role === 'admin' ? 'admin' : 'customer',
      status: status === 'suspended' ? 'suspended' : 'active',
      createdAt: createdAt || new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      db.users[existingIdx] = { ...db.users[existingIdx], ...record };
      return db.users[existingIdx];
    }
    db.users.push(record);
    return record;
  });

  sendJson(res, 201, { user });
});

router.get('/users/:id', (req, res) => {
  const actor = requireAuthOrInternal(req, res);
  if (!actor) return;
  if (actor.role !== 'internal' && actor.role !== 'admin' && actor.sub !== req.params.id) {
    return sendError(res, 403, 'Forbidden.');
  }

  const user = store.read().users.find((u) => u.id === req.params.id);
  if (!user) return sendError(res, 404, 'User not found.');
  sendJson(res, 200, { user });
});

router.put('/users/:id', (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  if (actor.role !== 'admin' && actor.sub !== req.params.id) {
    return sendError(res, 403, 'You can only update your own profile.');
  }

  const { fullName, phone, driverLicense, address, avatarUrl } = req.body || {};
  if (avatarUrl !== undefined && String(avatarUrl).length > 700000) {
    return sendError(res, 400, 'Profile photo is too large. Please choose a smaller image.');
  }
  const updated = store.update((db) => {
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return null;
    if (fullName !== undefined && String(fullName).trim().length >= 2) {
      user.fullName = String(fullName).trim();
    }
    if (phone !== undefined) user.phone = String(phone).trim();
    if (driverLicense !== undefined) user.driverLicense = String(driverLicense).trim();
    if (address !== undefined) user.address = String(address).trim();
    if (avatarUrl !== undefined) user.avatarUrl = String(avatarUrl).trim();
    user.updatedAt = new Date().toISOString();
    return user;
  });

  if (!updated) return sendError(res, 404, 'User not found.');
  sendJson(res, 200, { user: updated });
});

router.patch('/users/:id/status', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const { status } = req.body || {};
  if (!['active', 'suspended'].includes(status)) {
    return sendError(res, 400, 'Status must be "active" or "suspended".');
  }

  const updated = store.update((db) => {
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return null;
    if (user.role === 'admin') return 'admin_error';
    user.status = status;
    user.updatedAt = new Date().toISOString();
    return user;
  });

  if (updated === 'admin_error') return sendError(res, 400, 'Cannot suspend an administrator account.');
  if (!updated) return sendError(res, 404, 'User not found.');
  sendJson(res, 200, { user: updated });
});

router.get('/users/:id/summary', async (req, res) => {
  const actor = requireAuth(req, res);
  if (!actor) return;
  if (actor.role !== 'admin' && actor.sub !== req.params.id) {
    return sendError(res, 403, 'Forbidden.');
  }
  const user = store.read().users.find((u) => u.id === req.params.id);
  if (!user) return sendError(res, 404, 'User not found.');

  let stats = { totalBookings: 0, activeBookings: 0, completedBookings: 0, totalSpent: 0 };
  try {
    const [bRes, pRes] = await Promise.all([
      serviceRequest(SERVICE_URLS.booking, 'GET', '/internal/bookings-summary'),
      serviceRequest(SERVICE_URLS.payment, 'GET', '/internal/payments-summary'),
    ]);
    if (bRes.ok && bRes.data?.byUser?.[user.id]) {
      stats = { ...stats, ...bRes.data.byUser[user.id] };
    }
    if (pRes.ok && pRes.data?.spendByUser?.[user.id] !== undefined) {
      stats.totalSpent = Number(pRes.data.spendByUser[user.id].toFixed(2));
    }
  } catch {
    // Fallback zeros
  }

  sendJson(res, 200, { user, stats });
});

const server = http.createServer((req, res) => router.handle(req, res));
server.listen(PORTS.user, '127.0.0.1', () => {
  console.log(`[UserService] running on http://127.0.0.1:${PORTS.user}`);
});
