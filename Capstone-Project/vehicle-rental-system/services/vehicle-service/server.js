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
      location: 'Kurnool',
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

const EXTRA_VEHICLES = [
  // Sedans
  {
    id: 'veh-111', make: 'Honda', model: 'Civic Touring', year: 2025, category: 'Sedan',
    plateNumber: 'AP-16-HC11', transmission: 'Automatic', fuelType: 'Petrol', seats: 5,
    dailyRate: 3200, deposit: 5000, color: '#1D4ED8', imageUrl: '/images/veh-111.jpg',
    location: 'Guntur', mileage: 7800, status: 'available', rating: 4.8, reviewCount: 14,
    features: ['Sunroof', 'Bose Audio', 'Apple CarPlay', 'Honda Sensing'],
    description: 'Sporty and refined sedan tailored for highway cruising across Andhra & Telangana.',
    createdAt: '2026-02-18T10:00:00.000Z',
  },
  {
    id: 'veh-112', make: 'Skoda', model: 'Superb L&K', year: 2024, category: 'Sedan',
    plateNumber: 'TS-09-SK12', transmission: 'Automatic', fuelType: 'Petrol', seats: 5,
    dailyRate: 4100, deposit: 6000, color: '#334155', imageUrl: '/images/veh-112.jpg',
    location: 'Hyderabad', mileage: 11200, status: 'available', rating: 4.9, reviewCount: 12,
    features: ['Ventilated Seats', 'Canton Sound', '3-Zone Climate', 'Matrix LED'],
    description: 'Executive space and legroom ideal for business travel and airport pickups.',
    createdAt: '2026-02-19T10:00:00.000Z',
  },
  {
    id: 'veh-113', make: 'Maruti Suzuki', model: 'Ciaz Alpha', year: 2024, category: 'Sedan',
    plateNumber: 'AP-39-CZ13', transmission: 'Automatic', fuelType: 'Hybrid', seats: 5,
    dailyRate: 2400, deposit: 4000, color: '#2563EB', imageUrl: '/images/veh-113.jpg',
    location: 'Rajahmundry', mileage: 16400, status: 'available', rating: 4.6, reviewCount: 19,
    features: ['Smart Hybrid', 'Cruise Control', 'Rear AC Vents', 'Keyless Entry'],
    description: 'Comfortable and economical hybrid sedan with generous rear cabin space.',
    createdAt: '2026-02-20T10:00:00.000Z',
  },
  // SUVs
  {
    id: 'veh-114', make: 'Mahindra', model: 'XUV700 AX7', year: 2025, category: 'SUV',
    plateNumber: 'AP-16-XV14', transmission: 'Automatic', fuelType: 'Diesel', seats: 7,
    dailyRate: 3800, deposit: 6000, color: '#0F172A', imageUrl: '/images/veh-114.jpg',
    location: 'Vijayawada', mileage: 9400, status: 'available', rating: 4.9, reviewCount: 22,
    features: ['ADAS Level 2', 'Skyroof', '360° Camera', '7-Seater'],
    description: 'Flagship 7-seater SUV with panoramic skyroof and dual HD screens.',
    createdAt: '2026-02-21T10:00:00.000Z',
  },
  {
    id: 'veh-115', make: 'Toyota', model: 'Fortuner Legender', year: 2025, category: 'SUV',
    plateNumber: 'KA-01-FT15', transmission: 'Automatic', fuelType: 'Diesel', seats: 7,
    dailyRate: 5200, deposit: 8000, color: '#1E293B', imageUrl: '/images/veh-115.jpg',
    location: 'Bangalore', mileage: 13200, status: 'available', rating: 4.9, reviewCount: 27,
    features: ['4x4', 'Ventilated Seats', 'JBL Audio', '7-Passenger'],
    description: 'Commanding body-on-frame SUV built for ghats, highways, and family tours.',
    createdAt: '2026-02-22T10:00:00.000Z',
  },
  {
    id: 'veh-116', make: 'Tata', model: 'Harrier Fearless', year: 2024, category: 'SUV',
    plateNumber: 'AP-31-HR16', transmission: 'Automatic', fuelType: 'Diesel', seats: 5,
    dailyRate: 3400, deposit: 5500, color: '#059669', imageUrl: '/images/veh-116.jpg',
    location: 'Visakhapatnam', mileage: 10800, status: 'available', rating: 4.7, reviewCount: 16,
    features: ['5-Star Safety', 'Panoramic Sunroof', 'JBL 10-Speaker', 'ADAS'],
    description: 'Bold 5-seater SUV with planted coastal highway dynamics and plush cabin.',
    createdAt: '2026-02-23T10:00:00.000Z',
  },
  // Electric
  {
    id: 'veh-117', make: 'Tesla', model: 'Model Y Performance', year: 2025, category: 'Electric',
    plateNumber: 'KA-03-EV17', transmission: 'Automatic', fuelType: 'Electric', seats: 5,
    dailyRate: 6200, deposit: 9000, color: '#0F172A', imageUrl: '/images/veh-117.jpg',
    location: 'Bangalore', mileage: 4100, status: 'available', rating: 5.0, reviewCount: 11,
    features: ['Dual Motor AWD', 'Autopilot', 'Glass Roof', 'Fast Charging'],
    description: 'All-electric crossover SUV delivering effortless acceleration and huge cargo space.',
    createdAt: '2026-02-24T10:00:00.000Z',
  },
  {
    id: 'veh-118', make: 'Tata', model: 'Nexon EV Max', year: 2025, category: 'Electric',
    plateNumber: 'AP-16-EV18', transmission: 'Automatic', fuelType: 'Electric', seats: 5,
    dailyRate: 2900, deposit: 4500, color: '#0D9488', imageUrl: '/images/veh-118.jpg',
    location: 'Vijayawada', mileage: 6300, status: 'available', rating: 4.7, reviewCount: 18,
    features: ['453 km Range', 'Ventilated Seats', 'Regen Braking', 'Fast Charge'],
    description: 'India favorite compact electric SUV for silent, zero-emission city trips.',
    createdAt: '2026-02-25T10:00:00.000Z',
  },
  {
    id: 'veh-119', make: 'Hyundai', model: 'Ioniq 5', year: 2025, category: 'Electric',
    plateNumber: 'TN-09-EV19', transmission: 'Automatic', fuelType: 'Electric', seats: 5,
    dailyRate: 4900, deposit: 7000, color: '#475569', imageUrl: '/images/veh-119.jpg',
    location: 'Chennai', mileage: 5200, status: 'available', rating: 4.9, reviewCount: 9,
    features: ['631 km Range', '800V Ultra-Fast Charge', 'V2L Power', 'Bose Audio'],
    description: 'Award-winning futuristic electric crossover with lounge-like flat floor interior.',
    createdAt: '2026-02-26T10:00:00.000Z',
  },
  // Luxury
  {
    id: 'veh-120', make: 'Mercedes-Benz', model: 'E-Class E220d', year: 2025, category: 'Luxury',
    plateNumber: 'TS-09-MB20', transmission: 'Automatic', fuelType: 'Diesel', seats: 5,
    dailyRate: 7500, deposit: 12000, color: '#1E293B', imageUrl: '/images/veh-120.jpg',
    location: 'Hyderabad', mileage: 7100, status: 'available', rating: 4.9, reviewCount: 15,
    features: ['Burmester Sound', 'Air Suspension', 'Rear Recliner', 'Ambient Lighting'],
    description: 'Long-wheelbase luxury sedan crafted for chauffeur-grade comfort.',
    createdAt: '2026-02-27T10:00:00.000Z',
  },
  {
    id: 'veh-121', make: 'Porsche', model: 'Panamera Platinum', year: 2025, category: 'Luxury',
    plateNumber: 'MH-12-PP21', transmission: 'Automatic', fuelType: 'Petrol', seats: 4,
    dailyRate: 11500, deposit: 15000, color: '#334155', imageUrl: '/images/veh-121.jpg',
    location: 'Pune', mileage: 3800, status: 'available', rating: 5.0, reviewCount: 8,
    features: ['PDK Transmission', 'Sport Chrono', 'Bose Surround', 'Adaptive Air'],
    description: 'Grand touring sports luxury sedan with unmistakable Porsche precision.',
    createdAt: '2026-02-28T10:00:00.000Z',
  },
  {
    id: 'veh-122', make: 'Jaguar', model: 'XF R-Dynamic', year: 2024, category: 'Luxury',
    plateNumber: 'TN-01-JG22', transmission: 'Automatic', fuelType: 'Petrol', seats: 5,
    dailyRate: 6800, deposit: 10000, color: '#0F172A', imageUrl: '/images/veh-122.jpg',
    location: 'Chennai', mileage: 9900, status: 'available', rating: 4.8, reviewCount: 10,
    features: ['Meridian Audio', 'Windsor Leather', 'Pivi Pro', '360° Camera'],
    description: 'British luxury executive sedan blending agile handling with timeless poise.',
    createdAt: '2026-03-01T10:00:00.000Z',
  },
  // Compact
  {
    id: 'veh-123', make: 'Maruti Suzuki', model: 'Swift ZXi+', year: 2025, category: 'Compact',
    plateNumber: 'AP-07-SW23', transmission: 'Automatic', fuelType: 'Petrol', seats: 5,
    dailyRate: 1800, deposit: 3000, color: '#DC2626', imageUrl: '/images/veh-123.jpg',
    location: 'Guntur', mileage: 12100, status: 'available', rating: 4.6, reviewCount: 31,
    features: ['25 km/l Mileage', 'Wireless CarPlay', '6 Airbags', 'Auto Climate'],
    description: 'Peppy, ultra-efficient city hatchback easy to park anywhere.',
    createdAt: '2026-03-02T10:00:00.000Z',
  },
  {
    id: 'veh-124', make: 'Hyundai', model: 'i20 N Line', year: 2025, category: 'Compact',
    plateNumber: 'AP-05-I24', transmission: 'Automatic', fuelType: 'Petrol', seats: 5,
    dailyRate: 2100, deposit: 3500, color: '#2563EB', imageUrl: '/images/veh-124.jpg',
    location: 'Kakinada', mileage: 8400, status: 'available', rating: 4.7, reviewCount: 17,
    features: ['Paddle Shifters', 'Sunroof', 'Bose Audio', 'Turbo Petrol'],
    description: 'Sport-tuned compact hatchback with crisp turbo response and twin exhaust.',
    createdAt: '2026-03-03T10:00:00.000Z',
  },
  {
    id: 'veh-125', make: 'Tata', model: 'Altroz XZ+', year: 2024, category: 'Compact',
    plateNumber: 'TS-03-AL25', transmission: 'Manual', fuelType: 'Petrol', seats: 5,
    dailyRate: 1950, deposit: 3000, color: '#4F46E5', imageUrl: '/images/veh-125.jpg',
    location: 'Warangal', mileage: 14500, status: 'available', rating: 4.6, reviewCount: 14,
    features: ['5-Star NCAP', 'Harman Audio', '90° Doors', 'Cruise Control'],
    description: 'Safe, spacious premium hatchback suited for everyday city and intercity trips.',
    createdAt: '2026-03-04T10:00:00.000Z',
  },
  // Vans
  {
    id: 'veh-126', make: 'Toyota', model: 'Innova Hycross ZX', year: 2025, category: 'Van',
    plateNumber: 'AP-16-IN26', transmission: 'Automatic', fuelType: 'Hybrid', seats: 7,
    dailyRate: 4400, deposit: 6500, color: '#64748B', imageUrl: '/images/veh-126.jpg',
    location: 'Vijayawada', mileage: 8900, status: 'available', rating: 4.9, reviewCount: 25,
    features: ['Ottoman Captain Seats', 'Strong Hybrid', 'Panoramic Sunroof', 'ADAS'],
    description: 'Ultra-smooth 7-seater hybrid MPV with ottoman lounge seats for family pilgrimages.',
    createdAt: '2026-03-05T10:00:00.000Z',
  },
  {
    id: 'veh-127', make: 'Kia', model: 'Carnival Limousine', year: 2025, category: 'Van',
    plateNumber: 'TS-09-KC27', transmission: 'Automatic', fuelType: 'Diesel', seats: 7,
    dailyRate: 5800, deposit: 8500, color: '#334155', imageUrl: '/images/veh-127.jpg',
    location: 'Hyderabad', mileage: 6200, status: 'available', rating: 4.9, reviewCount: 13,
    features: ['VIP Lounge Seats', 'Dual Sunroof', 'Power Sliding Doors', 'Bose 12-Speaker'],
    description: 'Executive luxury MPV offering business-class travel for groups and families.',
    createdAt: '2026-03-06T10:00:00.000Z',
  },
  {
    id: 'veh-128', make: 'Mercedes-Benz', model: 'V-Class Marco Polo', year: 2024, category: 'Van',
    plateNumber: 'AP-03-VC28', transmission: 'Automatic', fuelType: 'Diesel', seats: 7,
    dailyRate: 5400, deposit: 8000, color: '#475569', imageUrl: '/images/veh-128.jpg',
    location: 'Tirupati', mileage: 11700, status: 'available', rating: 4.8, reviewCount: 11,
    features: ['7-Passenger Lounge', 'Dual Sliding Doors', 'Rear Climate', 'Burmester Audio'],
    description: 'Premium Mercedes passenger van ideal for Tirupati group trips and corporate shuttles.',
    createdAt: '2026-03-07T10:00:00.000Z',
  },
];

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

// Backfill imageUrl and add new fleet vehicles if missing in persisted vehicle-db.json
store.update((db) => {
  let changed = false;
  if (!Array.isArray(db.vehicles)) db.vehicles = [];
  const existingIds = new Set(db.vehicles.map((v) => v.id));
  for (const extra of EXTRA_VEHICLES) {
    if (!existingIds.has(extra.id)) {
      db.vehicles.push(extra);
      changed = true;
    }
  }
  for (const v of db.vehicles) {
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
