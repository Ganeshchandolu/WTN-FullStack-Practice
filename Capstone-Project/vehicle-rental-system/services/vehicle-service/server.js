'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const { PORTS, SERVICE_URLS } = require('../shared/config');
const { JsonStore } = require('../shared/store');
const { requireAdmin, isInternalRequest } = require('../shared/auth');
const { Router, sendJson, sendError, createHealthPayload } = require('../shared/http');
const { serviceRequest } = require('../shared/client');

const store = new JsonStore('vehicle-db.json', () => ({
  vehicles: [
    {
      id: 'veh-101',
      make: 'Toyota',
      model: 'Camry Hybrid',
      year: 2025,
      category: 'Sedan',
      plateNumber: 'DF-8412-CA',
      transmission: 'Automatic',
      fuelType: 'Hybrid',
      seats: 5,
      dailyRate: 64,
      deposit: 200,
      color: '#2563EB',
      imageUrl: '/images/veh-101.jpg',
      location: 'Vijayawada',
      mileage: 12450,
      status: 'available',
      rating: 4.8,
      reviewCount: 18,
      features: ['Apple CarPlay', 'Adaptive Cruise', 'Lane Assist', 'Backup Camera'],
      description: 'Fuel-efficient midsize sedan perfect for city commutes and 3-day weekend getaways.',
      createdAt: '2026-01-12T10:00:00.000Z',
    },
    {
      id: 'veh-102',
      make: 'Tesla',
      model: 'Model 3 Long Range',
      year: 2025,
      category: 'Electric',
      plateNumber: 'DF-EV03-CA',
      transmission: 'Automatic',
      fuelType: 'Electric',
      seats: 5,
      dailyRate: 92,
      deposit: 300,
      color: '#0F172A',
      imageUrl: '/images/veh-102.jpg',
      location: 'Hyderabad',
      mileage: 8900,
      status: 'available',
      rating: 4.9,
      reviewCount: 24,
      features: ['Autopilot', '358 mi Range', 'Supercharging', 'Glass Roof'],
      description: 'Quiet, exhilarating all-electric driving with instant torque and long-range battery.',
      createdAt: '2026-01-15T10:00:00.000Z',
    },
    {
      id: 'veh-103',
      make: 'Honda',
      model: 'CR-V Touring',
      year: 2024,
      category: 'SUV',
      plateNumber: 'DF-4421-CA',
      transmission: 'Automatic',
      fuelType: 'Hybrid',
      seats: 5,
      dailyRate: 84,
      deposit: 250,
      color: '#059669',
      imageUrl: '/images/veh-103.jpg',
      location: 'Vijayawada',
      mileage: 19300,
      status: 'available',
      rating: 4.7,
      reviewCount: 15,
      features: ['AWD', 'Panoramic Roof', 'Wireless Charging', 'Heated Seats'],
      description: 'Spacious crossover SUV with generous cargo room and confident all-weather handling.',
      createdAt: '2026-01-18T10:00:00.000Z',
    },
    {
      id: 'veh-104',
      make: 'BMW',
      model: '5 Series 530i',
      year: 2025,
      category: 'Luxury',
      plateNumber: 'DF-LUX9-CA',
      transmission: 'Automatic',
      fuelType: 'Petrol',
      seats: 5,
      dailyRate: 145,
      deposit: 400,
      color: '#334155',
      imageUrl: '/images/veh-104.jpg',
      location: 'Hyderabad',
      mileage: 6420,
      status: 'available',
      rating: 4.9,
      reviewCount: 11,
      features: ['Harman Kardon Audio', 'Leather Interior', 'HUD Display', 'Parking Assist'],
      description: 'Executive luxury sedan combining refined comfort with dynamic highway poise.',
      createdAt: '2026-01-22T10:00:00.000Z',
    },
    {
      id: 'veh-105',
      make: 'Volkswagen',
      model: 'Golf GTI',
      year: 2024,
      category: 'Compact',
      plateNumber: 'DF-2290-CA',
      transmission: 'Manual',
      fuelType: 'Petrol',
      seats: 5,
      dailyRate: 56,
      deposit: 200,
      color: '#DC2626',
      imageUrl: '/images/veh-105.jpg',
      location: 'Visakhapatnam',
      mileage: 15800,
      status: 'available',
      rating: 4.6,
      reviewCount: 13,
      features: ['Sport Mode', 'Digital Cockpit', 'Heated Steering', 'Easy Park'],
      description: 'Nimble hot-hatch compact ideal for tight urban parking and spirited coastal drives.',
      createdAt: '2026-01-25T10:00:00.000Z',
    },
    {
      id: 'veh-106',
      make: 'Ford',
      model: 'Expedition XLT',
      year: 2024,
      category: 'SUV',
      plateNumber: 'DF-7780-CA',
      transmission: 'Automatic',
      fuelType: 'Petrol',
      seats: 7,
      dailyRate: 118,
      deposit: 350,
      color: '#475569',
      imageUrl: '/images/veh-106.jpg',
      location: 'Hyderabad',
      mileage: 22100,
      status: 'available',
      rating: 4.7,
      reviewCount: 9,
      features: ['7-Passenger Seating', '360° Camera', 'Tri-Zone Climate', 'Tow Package'],
      description: 'Full-size family SUV built for road trips, luggage, and group comfort.',
      createdAt: '2026-02-01T10:00:00.000Z',
    },
    {
      id: 'veh-107',
      make: 'Rivian',
      model: 'R1S Dual-Motor',
      year: 2025,
      category: 'Electric',
      plateNumber: 'DF-EV88-CA',
      transmission: 'Automatic',
      fuelType: 'Electric',
      seats: 7,
      dailyRate: 158,
      deposit: 450,
      color: '#0D9488',
      imageUrl: '/images/veh-107.jpg',
      location: 'Vijayawada',
      mileage: 5200,
      status: 'available',
      rating: 5.0,
      reviewCount: 7,
      features: ['All-Terrain AWD', 'Air Suspension', 'Camp Mode', 'Fast Charging'],
      description: 'Adventure-ready luxury electric SUV with three rows and remarkable range.',
      createdAt: '2026-02-05T10:00:00.000Z',
    },
    {
      id: 'veh-108',
      make: 'Mercedes-Benz',
      model: 'Sprinter Passenger',
      year: 2024,
      category: 'Van',
      plateNumber: 'DF-VAN4-CA',
      transmission: 'Automatic',
      fuelType: 'Diesel',
      seats: 9,
      dailyRate: 132,
      deposit: 350,
      color: '#64748B',
      imageUrl: '/images/veh-108.jpg',
      location: 'Hyderabad',
      mileage: 28400,
      status: 'available',
      rating: 4.6,
      reviewCount: 10,
      features: ['9 Seats', 'Rear AC', 'High Roof', 'USB-C Every Row'],
      description: 'Premium passenger van tailored for executive shuttles, retreats, and large families.',
      createdAt: '2026-02-08T10:00:00.000Z',
    },
    {
      id: 'veh-109',
      make: 'Hyundai',
      model: 'Elantra SE',
      year: 2024,
      category: 'Compact',
      plateNumber: 'DF-3105-CA',
      transmission: 'Automatic',
      fuelType: 'Petrol',
      seats: 5,
      dailyRate: 48,
      deposit: 150,
      color: '#4F46E5',
      imageUrl: '/images/veh-109.jpg',
      location: 'Visakhapatnam',
      mileage: 17650,
      status: 'available',
      rating: 4.5,
      reviewCount: 21,
      features: ['Great MPG', 'Wireless CarPlay', 'Blind Spot Alert', 'Bluetooth'],
      description: 'Smart, budget-friendly everyday sedan with modern safety technology.',
      createdAt: '2026-02-11T10:00:00.000Z',
    },
    {
      id: 'veh-110',
      make: 'Audi',
      model: 'A6 Prestige',
      year: 2024,
      category: 'Luxury',
      plateNumber: 'DF-AUX2-CA',
      transmission: 'Automatic',
      fuelType: 'Petrol',
      seats: 5,
      dailyRate: 138,
      deposit: 400,
      color: '#1E293B',
      imageUrl: '/images/veh-110.jpg',
      location: 'Vijayawada',
      mileage: 14120,
      status: 'maintenance',
      rating: 4.8,
      reviewCount: 6,
      features: ['Quattro AWD', 'Matrix LED', 'Massage Seats', 'Virtual Cockpit'],
      description: 'Currently undergoing scheduled brake and tire inspection before returning to active service.',
      createdAt: '2026-02-15T10:00:00.000Z',
    },
  ],
}));

const DEFAULT_VEHICLE_IMAGES = {
  'veh-101': '/images/veh-101.jpg',
  'veh-102': '/images/veh-102.jpg',
  'veh-103': '/images/veh-103.jpg',
  'veh-104': '/images/veh-104.jpg',
  'veh-105': '/images/veh-105.jpg',
  'veh-106': '/images/veh-106.jpg',
  'veh-107': '/images/veh-107.jpg',
  'veh-108': '/images/veh-108.jpg',
  'veh-109': '/images/veh-109.jpg',
  'veh-110': '/images/veh-110.jpg',
};

// Backfill imageUrl for existing persisted vehicle records
store.update((db) => {
  let changed = false;
  for (const v of db.vehicles || []) {
    if (!v.imageUrl && DEFAULT_VEHICLE_IMAGES[v.id]) {
      v.imageUrl = DEFAULT_VEHICLE_IMAGES[v.id];
      changed = true;
    }
  }
  return changed;
});

const VALID_CATEGORIES = ['Sedan', 'SUV', 'Electric', 'Luxury', 'Compact', 'Van'];
const VALID_STATUSES = ['available', 'maintenance', 'retired'];

const router = new Router();

router.get('/health', (req, res) => {
  const db = store.read();
  sendJson(res, 200, createHealthPayload('VehicleService', PORTS.vehicle, {
    vehiclesCount: db.vehicles.length,
    availableCount: db.vehicles.filter((v) => v.status === 'available').length,
    dependencies: ['BookingService'],
  }));
});

router.get('/vehicles/categories', (req, res) => {
  const vehicles = store.read().vehicles;
  const counts = {};
  for (const cat of VALID_CATEGORIES) counts[cat] = 0;
  for (const v of vehicles) {
    counts[v.category] = (counts[v.category] || 0) + 1;
  }
  sendJson(res, 200, { categories: counts });
});

router.get('/vehicles', async (req, res) => {
  const {
    search = '',
    category = '',
    transmission = '',
    fuelType = '',
    minSeats = '',
    maxPrice = '',
    status = '',
    pickupDate = '',
    returnDate = '',
    onlyAvailable = '',
    sort = 'recommended',
  } = req.query;

  let vehicles = store.read().vehicles;

  if (search) {
    const STOP_WORDS = new Set(['car', 'cars', 'vehicle', 'vehicles', 'auto', 'autos', 'rent', 'rental', 'in', 'at', 'near', 'for', 'available']);
    const rawTokens = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const meaningful = rawTokens.filter((t) => !STOP_WORDS.has(t));
    const tokens = meaningful.length > 0 ? meaningful : rawTokens;

    const scoreVehicle = (v) => {
      const haystack = [
        v.make,
        v.model,
        v.year,
        v.category,
        v.plateNumber,
        v.location,
        v.fuelType,
        v.transmission,
        v.description,
        ...(v.features || []),
      ]
        .join(' ')
        .toLowerCase();
      return tokens.reduce((cnt, t) => cnt + (haystack.includes(t) ? 1 : 0), 0);
    };

    const exactMatches = vehicles.filter((v) => scoreVehicle(v) === tokens.length);
    if (exactMatches.length > 0) {
      vehicles = exactMatches;
    } else if (tokens.length > 1) {
      vehicles = vehicles
        .map((v) => ({ v, score: scoreVehicle(v) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.v);
    } else {
      vehicles = [];
    }
  }
  if (category && category !== 'all') vehicles = vehicles.filter((v) => v.category.toLowerCase() === category.toLowerCase());
  if (transmission && transmission !== 'all') vehicles = vehicles.filter((v) => v.transmission.toLowerCase() === transmission.toLowerCase());
  if (fuelType && fuelType !== 'all') vehicles = vehicles.filter((v) => v.fuelType.toLowerCase() === fuelType.toLowerCase());
  if (minSeats) vehicles = vehicles.filter((v) => v.seats >= Number(minSeats));
  if (maxPrice) vehicles = vehicles.filter((v) => v.dailyRate <= Number(maxPrice));
  if (status && status !== 'all') vehicles = vehicles.filter((v) => v.status === status);

  let occupiedSet = new Set();
  const checkingDates = Boolean(pickupDate && returnDate);
  if (checkingDates) {
    try {
      const qs = new URLSearchParams({ pickupDate, returnDate }).toString();
      const occRes = await serviceRequest(SERVICE_URLS.booking, 'GET', `/internal/occupied-vehicles?${qs}`);
      if (occRes.ok && Array.isArray(occRes.data?.occupiedVehicleIds)) {
        occupiedSet = new Set(occRes.data.occupiedVehicleIds);
      }
    } catch (err) {
      console.warn('[VehicleService] Availability lookup warning:', err.message);
    }
  }

  let result = vehicles.map((v) => {
    const dateBlocked = occupiedSet.has(v.id);
    const availableForDates = v.status === 'available' && !dateBlocked;
    return {
      ...v,
      availableForDates,
      availabilityReason: v.status !== 'available'
        ? (v.status === 'maintenance' ? 'In maintenance' : 'Retired')
        : (dateBlocked ? 'Booked for selected dates' : 'Available'),
    };
  });

  if (onlyAvailable === 'true') {
    result = result.filter((v) => v.availableForDates);
  }

  if (sort === 'price_asc') result.sort((a, b) => a.dailyRate - b.dailyRate);
  else if (sort === 'price_desc') result.sort((a, b) => b.dailyRate - a.dailyRate);
  else if (sort === 'rating') result.sort((a, b) => b.rating - a.rating);
  else result.sort((a, b) => Number(b.availableForDates) - Number(a.availableForDates) || b.rating - a.rating);

  sendJson(res, 200, {
    vehicles: result,
    total: result.length,
    checkedDates: checkingDates ? { pickupDate, returnDate } : null,
  });
});

router.get('/vehicles/:id', async (req, res) => {
  const vehicle = store.read().vehicles.find((v) => v.id === req.params.id);
  if (!vehicle) return sendError(res, 404, 'Vehicle not found.');

  let reviews = [];
  try {
    const revRes = await serviceRequest(SERVICE_URLS.booking, 'GET', `/bookings/feedback/all?vehicleId=${encodeURIComponent(vehicle.id)}`);
    if (revRes.ok && Array.isArray(revRes.data?.feedback)) {
      reviews = revRes.data.feedback;
    }
  } catch {
    // Optional
  }

  sendJson(res, 200, { vehicle, reviews });
});

router.post('/vehicles', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const {
    make, model, year, category, plateNumber, transmission = 'Automatic',
    fuelType = 'Petrol', seats = 5, dailyRate, deposit = 200, color = '#2563EB', imageUrl = '',
    location = 'Downtown Hub', mileage = 0, status = 'available', features = [], description = '',
  } = req.body || {};

  if (!make || !model || !category || !plateNumber || !dailyRate) {
    return sendError(res, 400, 'make, model, category, plateNumber, and dailyRate are required.');
  }
  if (!VALID_CATEGORIES.includes(category)) {
    return sendError(res, 400, `Category must be one of: ${VALID_CATEGORIES.join(', ')}`);
  }
  if (Number(dailyRate) <= 0) return sendError(res, 400, 'Daily rate must be greater than zero.');

  const duplicate = store.read().vehicles.find(
    (v) => v.plateNumber.toLowerCase() === String(plateNumber).trim().toLowerCase()
  );
  if (duplicate) return sendError(res, 409, 'A vehicle with that plate number already exists.');

  const vehicle = {
    id: `veh-${crypto.randomBytes(3).toString('hex')}`,
    make: String(make).trim(),
    model: String(model).trim(),
    year: Number(year) || new Date().getFullYear(),
    category,
    plateNumber: String(plateNumber).trim().toUpperCase(),
    transmission,
    fuelType,
    seats: Math.max(2, Number(seats) || 5),
    dailyRate: Number(dailyRate),
    deposit: Math.max(0, Number(deposit) || 200),
    color: String(color || '#2563EB'),
    imageUrl: String(imageUrl || '').trim(),
    location: String(location || 'Downtown Hub').trim(),
    mileage: Math.max(0, Number(mileage) || 0),
    status: VALID_STATUSES.includes(status) ? status : 'available',
    rating: 5.0,
    reviewCount: 0,
    features: Array.isArray(features)
      ? features.map((f) => String(f).trim()).filter(Boolean)
      : String(features || '').split(',').map((f) => f.trim()).filter(Boolean),
    description: String(description || '').trim(),
    createdAt: new Date().toISOString(),
  };

  store.update((db) => {
    db.vehicles.unshift(vehicle);
  });

  sendJson(res, 201, { vehicle });
});

router.put('/vehicles/:id', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const updated = store.update((db) => {
    const vehicle = db.vehicles.find((v) => v.id === req.params.id);
    if (!vehicle) return null;
    const fields = ['make', 'model', 'year', 'category', 'plateNumber', 'transmission', 'fuelType', 'seats', 'dailyRate', 'deposit', 'color', 'imageUrl', 'location', 'mileage', 'status', 'description'];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        if (['year', 'seats', 'dailyRate', 'deposit', 'mileage'].includes(f)) {
          vehicle[f] = Number(req.body[f]);
        } else if (f === 'plateNumber') {
          vehicle[f] = String(req.body[f]).trim().toUpperCase();
        } else {
          vehicle[f] = req.body[f];
        }
      }
    }
    if (req.body.features !== undefined) {
      vehicle.features = Array.isArray(req.body.features)
        ? req.body.features.map((x) => String(x).trim()).filter(Boolean)
        : String(req.body.features).split(',').map((x) => x.trim()).filter(Boolean);
    }
    vehicle.updatedAt = new Date().toISOString();
    return vehicle;
  });

  if (!updated) return sendError(res, 404, 'Vehicle not found.');
  sendJson(res, 200, { vehicle: updated });
});

router.patch('/vehicles/:id/status', (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const { status } = req.body || {};
  if (!VALID_STATUSES.includes(status)) {
    return sendError(res, 400, `Status must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  const updated = store.update((db) => {
    const vehicle = db.vehicles.find((v) => v.id === req.params.id);
    if (!vehicle) return null;
    vehicle.status = status;
    vehicle.updatedAt = new Date().toISOString();
    return vehicle;
  });

  if (!updated) return sendError(res, 404, 'Vehicle not found.');
  sendJson(res, 200, { vehicle: updated });
});

router.delete('/vehicles/:id', async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  try {
    const actRes = await serviceRequest(SERVICE_URLS.booking, 'GET', `/internal/vehicles/${encodeURIComponent(req.params.id)}/active-count`);
    if (actRes.ok && actRes.data?.activeCount > 0) {
      return sendError(res, 409, 'Cannot delete vehicle with active or pending bookings. Set it to maintenance or retired instead.');
    }
  } catch {
    // Allow delete check gracefully if booking service unreachable
  }

  const removed = store.update((db) => {
    const idx = db.vehicles.findIndex((v) => v.id === req.params.id);
    if (idx === -1) return null;
    const [item] = db.vehicles.splice(idx, 1);
    return item;
  });

  if (!removed) return sendError(res, 404, 'Vehicle not found.');
  sendJson(res, 200, { deleted: true, vehicle: removed });
});

router.post('/internal/vehicles/:id/rating', (req, res) => {
  if (!isInternalRequest(req)) return sendError(res, 403, 'Internal service endpoint.');
  const { rating } = req.body || {};
  const numericRating = Number(rating);
  if (!numericRating || numericRating < 1 || numericRating > 5) {
    return sendError(res, 400, 'Rating must be between 1 and 5.');
  }

  const updated = store.update((db) => {
    const v = db.vehicles.find((item) => item.id === req.params.id);
    if (!v) return null;
    const totalScore = (v.rating * v.reviewCount) + numericRating;
    v.reviewCount += 1;
    v.rating = Number((totalScore / v.reviewCount).toFixed(1));
    return v;
  });

  if (!updated) return sendError(res, 404, 'Vehicle not found.');
  sendJson(res, 200, { vehicle: updated });
});

router.post('/internal/vehicles/:id/mileage', (req, res) => {
  if (!isInternalRequest(req)) return sendError(res, 403, 'Internal service endpoint.');
  const { mileage } = req.body || {};
  if (mileage === undefined || Number(mileage) < 0) return sendError(res, 400, 'Valid mileage required.');
  const updated = store.update((db) => {
    const v = db.vehicles.find((item) => item.id === req.params.id);
    if (!v) return null;
    if (Number(mileage) > v.mileage) v.mileage = Number(mileage);
    return v;
  });
  if (!updated) return sendError(res, 404, 'Vehicle not found.');
  sendJson(res, 200, { vehicle: updated });
});

const server = http.createServer((req, res) => router.handle(req, res));
server.listen(PORTS.vehicle, '127.0.0.1', () => {
  console.log(`[VehicleService] running on http://127.0.0.1:${PORTS.vehicle}`);
});
