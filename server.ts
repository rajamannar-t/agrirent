import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  AP_LOCATION_HUBS,
  DISTRICT_OPTIONS,
  estimateDriveMinutes,
  estimateRoadDistanceKm,
  getDistrictCoordinates,
} from './src/shared/locations';
import {
  filterAndSortNearbyMachines,
  packLoadsFFD,
  scheduleBookingsEDF,
  type MachineSortOption,
} from './src/shared/algorithms';
import type {
  BookingStatus,
  DistrictName,
  MachineCategory,
  UserRole,
  VehicleType,
} from './src/shared/types';
import {
  hashPassword,
  isAdminConfigured,
  loadStore,
  saveStore,
  signJwt,
  toPublicUser,
  verifyJwt,
  verifyPassword,
  type TokenPayload,
} from './src/server/store';
import { AGRISYNC_OPENAPI_SPEC } from './src/server/openapi';
import { IMG_HARVESTER, IMG_ROTAVATOR, IMG_TRACTOR, IMG_VEHICLE } from './src/server/seedData';

interface AuthedRequest extends Request {
  user?: TokenPayload;
}

const PORT = Number(process.env.PORT) || 3000;

function pickMachineImage(category: MachineCategory): string {
  switch (category) {
    case 'HARVESTER':
    case 'THRESHER':
      return IMG_HARVESTER;
    case 'ROTAVATOR':
    case 'PLANTER':
      return IMG_ROTAVATOR;
    default:
      return IMG_TRACTOR;
  }
}

function isDistrictName(value: unknown): value is DistrictName {
  return typeof value === 'string' && DISTRICT_OPTIONS.includes(value as DistrictName);
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyJwt(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.user = payload;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission for this action.' });
      return;
    }
    next();
  };
}

async function fetchOpenRouteServiceMatrix(
  originLat: number,
  originLng: number,
  targets: Array<{ id: string; lat: number; lng: number }>,
): Promise<Map<string, { distanceKm: number; durationMinutes: number; source: 'openrouteservice' | 'road_estimate' }>> {
  const lookup = new Map<
    string,
    { distanceKm: number; durationMinutes: number; source: 'openrouteservice' | 'road_estimate' }
  >();
  const apiKey = process.env.OPENROUTESERVICE_API_KEY?.trim();

  if (apiKey && targets.length > 0) {
    try {
      const locations = [[originLng, originLat], ...targets.map((t) => [t.lng, t.lat])];
      const response = await fetch('https://api.openrouteservice.org/v2/matrix/driving-car', {
        method: 'POST',
        headers: {
          Authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          locations,
          sources: [0],
          destinations: targets.map((_, idx) => idx + 1),
          metrics: ['distance', 'duration'],
          units: 'km',
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (response.ok) {
        const data = (await response.json()) as {
          distances?: number[][];
          durations?: number[][];
        };
        const distances = data.distances?.[0];
        const durations = data.durations?.[0];
        if (distances && durations) {
          targets.forEach((target, idx) => {
            const km = distances[idx];
            const sec = durations[idx];
            if (typeof km === 'number' && Number.isFinite(km)) {
              lookup.set(target.id, {
                distanceKm: Math.round(km * 10) / 10,
                durationMinutes: typeof sec === 'number' ? Math.max(4, Math.round(sec / 60)) : estimateDriveMinutes(km),
                source: 'openrouteservice',
              });
            }
          });
          return lookup;
        }
      }
    } catch {
      // Gracefully fall back to calibrated AP road-distance estimates
    }
  }

  for (const target of targets) {
    const distanceKm = estimateRoadDistanceKm(originLat, originLng, target.lat, target.lng);
    lookup.set(target.id, {
      distanceKm,
      durationMinutes: estimateDriveMinutes(distanceKm),
      source: 'road_estimate',
    });
  }
  return lookup;
}

const VALID_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  REQUESTED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: ['PAYMENT_RECORDED'],
  PAYMENT_RECORDED: [],
  CANCELLED: [],
};

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Load seed/persisted store at boot
  loadStore();

  // ---- Locations & OpenAPI ----
  app.get('/api/locations', (_req, res) => {
    res.json({
      districts: DISTRICT_OPTIONS,
      hubs: AP_LOCATION_HUBS,
      routingProvider: process.env.OPENROUTESERVICE_API_KEY?.trim() ? 'openrouteservice' : 'road_estimate',
    });
  });

  app.get('/api/docs/openapi', (_req, res) => {
    res.json(AGRISYNC_OPENAPI_SPEC);
  });

  // ---- Auth ----
  app.get('/api/auth/admin-status', (_req, res) => {
    const store = loadStore();
    const envConfigured = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
    res.json({
      adminConfigured: isAdminConfigured(store),
      envOverrideActive: envConfigured,
    });
  });

  app.post('/api/auth/admin-claim', (req, res) => {
    const store = loadStore();
    if (isAdminConfigured(store)) {
      res.status(409).json({ error: 'Administrator access is already provisioned.' });
      return;
    }
    const { fullName, email, password } = req.body as {
      fullName?: string;
      email?: string;
      password?: string;
    };
    const cleanEmail = (email || 'admin@agrisync.in').trim().toLowerCase();
    const cleanName = (fullName || 'AgriSync Admin').trim();
    if (!password || password.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
      return;
    }
    if (store.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const { salt, hash } = hashPassword(password);
    const adminUser = {
      id: `u-admin-${Date.now()}`,
      fullName: cleanName,
      email: cleanEmail,
      phone: '9848000001',
      role: 'ADMIN' as const,
      district: 'Guntur' as const,
      village: 'Guntur HQ',
      lat: 16.3067,
      lng: 80.4365,
      passwordSalt: salt,
      passwordHash: hash,
      active: true,
      createdAt: new Date().toISOString(),
    };
    store.adminClaimed = true;
    store.users.push(adminUser);
    saveStore(store);
    const token = signJwt(adminUser);
    res.status(201).json({ token, user: toPublicUser(adminUser) });
  });

  app.post('/api/auth/register', (req, res) => {
    const store = loadStore();
    const { fullName, email, phone, password, role, district, village } = req.body as {
      fullName?: string;
      email?: string;
      phone?: string;
      password?: string;
      role?: string;
      district?: string;
      village?: string;
    };

    if (!fullName?.trim() || !email?.trim() || !password || !role) {
      res.status(400).json({ error: 'Full name, email, password, and role are required.' });
      return;
    }
    if (role === 'ADMIN' || !['FARMER', 'MACHINERY_OWNER', 'VEHICLE_OWNER'].includes(role)) {
      res.status(400).json({ error: 'Admin accounts cannot be created via public signup.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (store.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'Email is already registered.' });
      return;
    }
    const chosenDistrict: DistrictName = isDistrictName(district) ? district : 'Guntur';
    const coords = getDistrictCoordinates(chosenDistrict);
    const { salt, hash } = hashPassword(password);

    const newUser = {
      id: `u-${Date.now()}`,
      fullName: fullName.trim(),
      email: cleanEmail,
      phone: (phone || '').trim(),
      role: role as UserRole,
      district: chosenDistrict,
      village: (village || chosenDistrict).trim(),
      lat: coords.lat,
      lng: coords.lng,
      passwordSalt: salt,
      passwordHash: hash,
      active: true,
      createdAt: new Date().toISOString(),
    };
    store.users.push(newUser);
    saveStore(store);

    const token = signJwt(newUser);
    res.status(201).json({ token, user: toPublicUser(newUser) });
  });

  app.post('/api/auth/login', (req, res) => {
    const store = loadStore();
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();

    // If ADMIN_PASSWORD env var is set, allow env-provisioned admin login
    const envAdminPass = process.env.ADMIN_PASSWORD?.trim();
    if (envAdminPass && (cleanEmail === 'admin@agrisync.in' || cleanEmail === 'admin')) {
      const provided = Buffer.from(password);
      const expected = Buffer.from(envAdminPass);
      if (provided.length === expected.length && cryptoTimingEqual(provided, expected)) {
        let admin = store.users.find((u) => u.role === 'ADMIN');
        if (!admin) {
          const { salt, hash } = hashPassword(envAdminPass);
          admin = {
            id: 'u-admin-env',
            fullName: 'AgriSync Admin',
            email: 'admin@agrisync.in',
            phone: '9848000001',
            role: 'ADMIN',
            district: 'Guntur',
            village: 'Guntur HQ',
            lat: 16.3067,
            lng: 80.4365,
            passwordSalt: salt,
            passwordHash: hash,
            active: true,
            createdAt: new Date().toISOString(),
          };
          store.users.push(admin);
          saveStore(store);
        }
        const token = signJwt(admin);
        res.json({ token, user: toPublicUser(admin) });
        return;
      }
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user = store.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'Account has been deactivated by admin.' });
      return;
    }
    const token = signJwt(user);
    res.json({ token, user: toPublicUser(user) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.user?.sub);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: toPublicUser(user) });
  });

  // ---- Machines ----
  app.get('/api/machines', async (req, res) => {
    const store = loadStore();
    const district = typeof req.query.district === 'string' ? req.query.district : 'Guntur';
    const category = typeof req.query.category === 'string' ? req.query.category : 'ALL';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const maxKm = Math.min(200, Math.max(1, Number(req.query.maxKm) || 30));
    const sortByRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'distance';
    const sortBy: MachineSortOption = ['distance', 'price', 'availability'].includes(sortByRaw)
      ? (sortByRaw as MachineSortOption)
      : 'distance';
    const allMode = req.query.all === 'true';

    let baseList = store.machines;
    if (category && category !== 'ALL') {
      baseList = baseList.filter((m) => m.category === category);
    }
    if (search) {
      baseList = baseList.filter(
        (m) =>
          m.name.toLowerCase().includes(search) ||
          m.brandModel.toLowerCase().includes(search) ||
          m.village.toLowerCase().includes(search) ||
          m.district.toLowerCase().includes(search),
      );
    }

    if (allMode || district === 'ALL') {
      const origin = getDistrictCoordinates('Guntur');
      const enriched = baseList.map((m) => ({
        ...m,
        distanceKm: estimateRoadDistanceKm(origin.lat, origin.lng, m.lat, m.lng),
        durationMinutes: estimateDriveMinutes(estimateRoadDistanceKm(origin.lat, origin.lng, m.lat, m.lng)),
        distanceSource: 'road_estimate' as const,
      }));
      res.json({
        machines: enriched,
        radiusKm: allMode ? null : maxKm,
        originDistrict: district,
        routingSource: process.env.OPENROUTESERVICE_API_KEY?.trim() ? 'openrouteservice' : 'road_estimate',
      });
      return;
    }

    const hubCoords = isDistrictName(district)
      ? getDistrictCoordinates(district)
      : { lat: 16.3067, lng: 80.4365 };
    const lat = Number.isFinite(Number(req.query.lat)) && req.query.lat !== undefined ? Number(req.query.lat) : hubCoords.lat;
    const lng = Number.isFinite(Number(req.query.lng)) && req.query.lng !== undefined ? Number(req.query.lng) : hubCoords.lng;

    const distanceMap = await fetchOpenRouteServiceMatrix(
      lat,
      lng,
      baseList.map((m) => ({ id: m.id, lat: m.lat, lng: m.lng })),
    );

    const machines = filterAndSortNearbyMachines(baseList, lat, lng, maxKm, sortBy, distanceMap);
    const routingSource =
      machines[0]?.distanceSource || (process.env.OPENROUTESERVICE_API_KEY?.trim() ? 'openrouteservice' : 'road_estimate');

    res.json({
      machines,
      radiusKm: maxKm,
      originDistrict: district,
      origin: { lat, lng },
      routingSource,
    });
  });

  app.get('/api/machines/mine', requireAuth, requireRoles('MACHINERY_OWNER', 'ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const list =
      req.user?.role === 'ADMIN'
        ? store.machines
        : store.machines.filter((m) => m.ownerId === req.user?.sub);
    res.json({ machines: list });
  });

  app.get('/api/machines/:id', (req, res) => {
    const store = loadStore();
    const machine = store.machines.find((m) => m.id === req.params.id);
    if (!machine) {
      res.status(404).json({ error: 'Machine not found.' });
      return;
    }
    const reviews = store.reviews.filter((r) => r.machineId === machine.id);
    const machineBookings = store.bookings.filter((b) => b.machineId === machine.id);
    const edf = scheduleBookingsEDF(machineBookings);
    res.json({ machine, reviews, edf });
  });

  app.post('/api/machines', requireAuth, requireRoles('MACHINERY_OWNER', 'ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const owner = store.users.find((u) => u.id === req.user?.sub);
    const body = req.body as {
      name?: string;
      category?: MachineCategory;
      brandModel?: string;
      powerSpec?: string;
      description?: string;
      ratePerHour?: number;
      ratePerDay?: number;
      district?: DistrictName;
      village?: string;
      available?: boolean;
      blockedDates?: string[];
    };

    if (!body.name?.trim() || !body.category || !Number(body.ratePerHour) || !Number(body.ratePerDay)) {
      res.status(400).json({ error: 'Name, category, hourly rate, and daily rate are required.' });
      return;
    }
    const district: DistrictName = isDistrictName(body.district) ? body.district : owner?.district || 'Guntur';
    const coords = getDistrictCoordinates(district);
    const machine = {
      id: `m-${Date.now()}`,
      ownerId: owner?.id || req.user!.sub,
      ownerName: owner?.fullName || req.user!.fullName,
      name: body.name.trim(),
      category: body.category,
      brandModel: (body.brandModel || 'Standard').trim(),
      powerSpec: (body.powerSpec || 'Ready for field use').trim(),
      description: (body.description || '').trim(),
      ratePerHour: Math.max(50, Number(body.ratePerHour)),
      ratePerDay: Math.max(300, Number(body.ratePerDay)),
      available: body.available !== false,
      blockedDates: Array.isArray(body.blockedDates) ? body.blockedDates : [],
      district,
      village: (body.village || district).trim(),
      lat: coords.lat,
      lng: coords.lng,
      imageUrl: pickMachineImage(body.category),
      avgRating: 0,
      reviewCount: 0,
      createdAt: new Date().toISOString(),
    };
    store.machines.unshift(machine);
    saveStore(store);
    res.status(201).json({ machine });
  });

  app.put('/api/machines/:id', requireAuth, requireRoles('MACHINERY_OWNER', 'ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const machine = store.machines.find((m) => m.id === req.params.id);
    if (!machine) {
      res.status(404).json({ error: 'Machine not found.' });
      return;
    }
    if (req.user?.role !== 'ADMIN' && machine.ownerId !== req.user?.sub) {
      res.status(403).json({ error: 'You can only update your own machines.' });
      return;
    }
    const body = req.body as Partial<typeof machine>;
    if (typeof body.name === 'string' && body.name.trim()) machine.name = body.name.trim();
    if (body.category) machine.category = body.category;
    if (typeof body.brandModel === 'string') machine.brandModel = body.brandModel.trim();
    if (typeof body.powerSpec === 'string') machine.powerSpec = body.powerSpec.trim();
    if (typeof body.description === 'string') machine.description = body.description.trim();
    if (typeof body.ratePerHour === 'number' && body.ratePerHour > 0) machine.ratePerHour = body.ratePerHour;
    if (typeof body.ratePerDay === 'number' && body.ratePerDay > 0) machine.ratePerDay = body.ratePerDay;
    if (typeof body.available === 'boolean') machine.available = body.available;
    if (Array.isArray(body.blockedDates)) machine.blockedDates = body.blockedDates;
    if (isDistrictName(body.district)) {
      machine.district = body.district;
      const coords = getDistrictCoordinates(body.district);
      machine.lat = coords.lat;
      machine.lng = coords.lng;
    }
    if (typeof body.village === 'string' && body.village.trim()) machine.village = body.village.trim();
    saveStore(store);
    res.json({ machine });
  });

  app.delete('/api/machines/:id', requireAuth, requireRoles('MACHINERY_OWNER', 'ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const index = store.machines.findIndex((m) => m.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Machine not found.' });
      return;
    }
    const machine = store.machines[index];
    if (req.user?.role !== 'ADMIN' && machine.ownerId !== req.user?.sub) {
      res.status(403).json({ error: 'You can only delete your own machines.' });
      return;
    }
    store.machines.splice(index, 1);
    saveStore(store);
    res.json({ deleted: true, id: machine.id });
  });

  // ---- Bookings & EDF Scheduler ----
  app.get('/api/bookings/schedule/edf/:machineId', (req, res) => {
    const store = loadStore();
    const machine = store.machines.find((m) => m.id === req.params.machineId);
    if (!machine) {
      res.status(404).json({ error: 'Machine not found.' });
      return;
    }
    const bookings = store.bookings.filter((b) => b.machineId === machine.id);
    const schedule = scheduleBookingsEDF(bookings, 8);
    res.json({
      machineId: machine.id,
      machineName: machine.name,
      algorithm: 'Earliest Deadline First (EDF)',
      workHoursPerDay: 8,
      ...schedule,
    });
  });

  app.get('/api/bookings/schedule/edf', (_req, res) => {
    const store = loadStore();
    const grouped = store.machines.map((m) => {
      const mb = store.bookings.filter((b) => b.machineId === m.id);
      const result = scheduleBookingsEDF(mb, 8);
      return {
        machineId: m.id,
        machineName: m.name,
        district: m.district,
        ownerName: m.ownerName,
        ...result,
      };
    }).filter((g) => g.slots.length > 0);
    res.json({ schedules: grouped });
  });

  app.get('/api/bookings', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    // Compute EDF priority across ALL active bookings on each machine first
    // so farmers see their true queue position rather than only among their own jobs.
    const allByMachine = new Map<string, typeof store.bookings>();
    for (const b of store.bookings) {
      const arr = allByMachine.get(b.machineId) || [];
      arr.push(b);
      allByMachine.set(b.machineId, arr);
    }
    const rankMap = new Map<string, { rank: number; onTime: boolean; start: number; end: number }>();
    for (const [, mBookings] of allByMachine.entries()) {
      const edf = scheduleBookingsEDF(mBookings, 8);
      for (const slot of edf.slots) {
        rankMap.set(slot.bookingId, {
          rank: slot.priorityOrder,
          onTime: slot.onTime,
          start: slot.scheduledStartOffsetHours,
          end: slot.scheduledEndOffsetHours,
        });
      }
    }

    let list = store.bookings;
    if (req.user?.role === 'FARMER') {
      list = list.filter((b) => b.farmerId === req.user?.sub);
    } else if (req.user?.role === 'MACHINERY_OWNER') {
      list = list.filter((b) => b.ownerId === req.user?.sub);
    }

    const enriched = [...list]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => {
        const rank = rankMap.get(b.id);
        return rank
          ? {
              ...b,
              edfPriorityRank: rank.rank,
              edfOnTime: rank.onTime,
              edfScheduledStartHour: rank.start,
              edfScheduledEndHour: rank.end,
            }
          : b;
      });
    res.json({ bookings: enriched });
  });

  app.post('/api/bookings', requireAuth, requireRoles('FARMER', 'ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const { machineId, startDate, deadlineDate, durationHours, rateUnit, notes } = req.body as {
      machineId?: string;
      startDate?: string;
      deadlineDate?: string;
      durationHours?: number;
      rateUnit?: 'HOUR' | 'DAY';
      notes?: string;
    };
    const machine = store.machines.find((m) => m.id === machineId);
    if (!machine) {
      res.status(404).json({ error: 'Selected machine was not found.' });
      return;
    }
    if (!startDate || !deadlineDate) {
      res.status(400).json({ error: 'Start date and deadline date are required.' });
      return;
    }
    if (deadlineDate < startDate) {
      res.status(400).json({ error: 'Deadline date must be on or after the start date.' });
      return;
    }
    if (machine.blockedDates.includes(startDate)) {
      res.status(409).json({ error: `This machine is unavailable on ${startDate}. Please pick another date.` });
      return;
    }
    const farmer = store.users.find((u) => u.id === req.user?.sub);
    const unit: 'HOUR' | 'DAY' = rateUnit === 'DAY' ? 'DAY' : 'HOUR';
    const rawDuration = Math.max(1, Number(durationHours) || 1);
    const unitRate = unit === 'DAY' ? machine.ratePerDay : machine.ratePerHour;
    const totalAmount = Math.round(unitRate * rawDuration);
    const hoursForEdf = unit === 'DAY' ? rawDuration * 8 : rawDuration;
    const now = new Date().toISOString();

    const booking = {
      id: `bk-${Date.now()}`,
      machineId: machine.id,
      machineName: machine.name,
      machineCategory: machine.category,
      ownerId: machine.ownerId,
      ownerName: machine.ownerName,
      farmerId: farmer?.id || req.user!.sub,
      farmerName: farmer?.fullName || req.user!.fullName,
      district: farmer?.district || machine.district,
      village: farmer?.village || machine.village,
      startDate,
      deadlineDate,
      durationHours: hoursForEdf,
      rateUnit: unit,
      unitRate,
      totalAmount,
      notes: (notes || '').trim(),
      status: 'REQUESTED' as const,
      createdAt: now,
      updatedAt: now,
    };
    store.bookings.unshift(booking);
    saveStore(store);

    const edf = scheduleBookingsEDF(store.bookings.filter((b) => b.machineId === machine.id));
    res.status(201).json({ booking, edf });
  });

  app.patch('/api/bookings/:id/status', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const booking = store.bookings.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const { status, paymentMethod, paymentReference } = req.body as {
      status?: BookingStatus;
      paymentMethod?: 'CASH' | 'UPI' | 'BANK_TRANSFER';
      paymentReference?: string;
    };
    if (!status) {
      res.status(400).json({ error: 'Target status is required.' });
      return;
    }
    const role = req.user!.role;
    const isOwner = booking.ownerId === req.user!.sub;
    const isFarmer = booking.farmerId === req.user!.sub;

    if (role !== 'ADMIN') {
      if (status === 'CANCELLED') {
        if (!isFarmer && !isOwner) {
          res.status(403).json({ error: 'Not authorized to cancel this booking.' });
          return;
        }
      } else if (!isOwner) {
        res.status(403).json({ error: 'Only the machinery owner or admin can update job progress.' });
        return;
      }
    }

    const allowed = VALID_TRANSITIONS[booking.status] || [];
    if (!allowed.includes(status)) {
      res.status(409).json({
        error: `Cannot transition booking from ${booking.status} to ${status}.`,
      });
      return;
    }

    booking.status = status;
    booking.updatedAt = new Date().toISOString();
    if (status === 'PAYMENT_RECORDED') {
      booking.paymentMethod = paymentMethod || 'UPI';
      booking.paymentRecordedAt = booking.updatedAt;
      booking.paymentReference = (paymentReference || `REF-${Date.now().toString().slice(-6)}`).trim();
    }
    saveStore(store);
    res.json({ booking });
  });

  // ---- Vehicles & Transport FFD ----
  app.get('/api/vehicles', (req, res) => {
    const store = loadStore();
    const district = typeof req.query.district === 'string' ? req.query.district : 'All';
    const vehicles =
      district && district !== 'All'
        ? store.vehicles.filter((v) => v.district === district)
        : store.vehicles;
    res.json({ vehicles });
  });

  app.post('/api/vehicles', requireAuth, requireRoles('VEHICLE_OWNER', 'ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const owner = store.users.find((u) => u.id === req.user?.sub);
    const body = req.body as {
      name?: string;
      registrationNumber?: string;
      type?: VehicleType;
      capacityKg?: number;
      ratePerTrip?: number;
      ratePerKm?: number;
      district?: DistrictName;
      village?: string;
      available?: boolean;
    };
    if (!body.name?.trim() || !body.registrationNumber?.trim() || !Number(body.capacityKg) || !Number(body.ratePerTrip)) {
      res.status(400).json({ error: 'Vehicle name, registration number, capacity (kg), and trip rate are required.' });
      return;
    }
    const district: DistrictName = isDistrictName(body.district) ? body.district : owner?.district || 'Guntur';
    const coords = getDistrictCoordinates(district);
    const vehicle = {
      id: `v-${Date.now()}`,
      ownerId: owner?.id || req.user!.sub,
      ownerName: owner?.fullName || req.user!.fullName,
      name: body.name.trim(),
      registrationNumber: body.registrationNumber.trim().toUpperCase(),
      type: body.type || 'MINI_TRUCK',
      capacityKg: Math.max(200, Number(body.capacityKg)),
      ratePerTrip: Math.max(300, Number(body.ratePerTrip)),
      ratePerKm: Math.max(5, Number(body.ratePerKm) || 25),
      available: body.available !== false,
      district,
      village: (body.village || district).trim(),
      lat: coords.lat,
      lng: coords.lng,
      imageUrl: IMG_VEHICLE,
      createdAt: new Date().toISOString(),
    };
    store.vehicles.unshift(vehicle);
    saveStore(store);
    res.status(201).json({ vehicle });
  });

  app.delete('/api/vehicles/:id', requireAuth, requireRoles('VEHICLE_OWNER', 'ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const index = store.vehicles.findIndex((v) => v.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    const vehicle = store.vehicles[index];
    if (req.user?.role !== 'ADMIN' && vehicle.ownerId !== req.user?.sub) {
      res.status(403).json({ error: 'You can only delete your own vehicles.' });
      return;
    }
    store.vehicles.splice(index, 1);
    saveStore(store);
    res.json({ deleted: true, id: vehicle.id });
  });

  app.get('/api/transport/loads', (req, res) => {
    const store = loadStore();
    const district = typeof req.query.district === 'string' ? req.query.district : 'All';
    const loads =
      district && district !== 'All'
        ? store.transportLoads.filter((l) => l.pickupDistrict === district)
        : store.transportLoads;
    res.json({ loads });
  });

  app.post('/api/transport/loads', requireAuth, requireRoles('FARMER', 'ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const farmer = store.users.find((u) => u.id === req.user?.sub);
    const body = req.body as {
      commodity?: string;
      weightKg?: number;
      pickupDistrict?: DistrictName;
      pickupVillage?: string;
      dropMarket?: string;
      neededByDate?: string;
    };
    if (!body.commodity?.trim() || !Number(body.weightKg) || !body.dropMarket?.trim() || !body.neededByDate) {
      res.status(400).json({ error: 'Commodity, weight (kg), drop market, and needed-by date are required.' });
      return;
    }
    const load = {
      id: `ld-${Date.now()}`,
      farmerId: farmer?.id || req.user!.sub,
      farmerName: farmer?.fullName || req.user!.fullName,
      commodity: body.commodity.trim(),
      weightKg: Math.max(25, Number(body.weightKg)),
      pickupDistrict: isDistrictName(body.pickupDistrict) ? body.pickupDistrict : farmer?.district || 'Guntur',
      pickupVillage: (body.pickupVillage || farmer?.village || 'Village').trim(),
      dropMarket: body.dropMarket.trim(),
      neededByDate: body.neededByDate,
      status: 'PENDING' as const,
      createdAt: new Date().toISOString(),
    };
    store.transportLoads.unshift(load);
    saveStore(store);
    res.status(201).json({ load });
  });

  app.get('/api/transport/optimize', (req, res) => {
    const store = loadStore();
    const district = typeof req.query.district === 'string' ? req.query.district : 'All';
    const result = packLoadsFFD(store.transportLoads, store.vehicles, district);
    res.json(result);
  });

  app.post('/api/transport/trips/accept', requireAuth, requireRoles('VEHICLE_OWNER', 'ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const { vehicleId, loadIds, tripId } = req.body as {
      vehicleId?: string;
      loadIds?: string[];
      tripId?: string;
    };
    if (!vehicleId || !Array.isArray(loadIds) || loadIds.length === 0) {
      res.status(400).json({ error: 'Vehicle ID and load IDs are required.' });
      return;
    }
    const vehicle = store.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    if (req.user?.role !== 'ADMIN' && vehicle.ownerId !== req.user?.sub) {
      res.status(403).json({ error: 'You can only accept trips for your own vehicle.' });
      return;
    }
    const targetLoads = store.transportLoads.filter((l) => loadIds.includes(l.id));
    const totalWeight = targetLoads.reduce((sum, l) => sum + l.weightKg, 0);
    if (totalWeight > vehicle.capacityKg) {
      res.status(409).json({ error: `Combined weight (${totalWeight} kg) exceeds vehicle capacity (${vehicle.capacityKg} kg).` });
      return;
    }
    const assignedTripId = tripId || `trip-${Date.now()}`;
    for (const load of targetLoads) {
      load.status = 'ASSIGNED';
      load.assignedVehicleId = vehicle.id;
      load.assignedTripId = assignedTripId;
      load.estimatedShareCost = Math.max(150, Math.round((load.weightKg / Math.max(1, totalWeight)) * vehicle.ratePerTrip));
    }
    saveStore(store);
    res.json({ accepted: true, tripId: assignedTripId, assignedCount: targetLoads.length });
  });

  app.patch('/api/transport/loads/:id/status', requireAuth, (req: AuthedRequest, res) => {
    const store = loadStore();
    const load = store.transportLoads.find((l) => l.id === req.params.id);
    if (!load) {
      res.status(404).json({ error: 'Transport load not found.' });
      return;
    }
    const { status } = req.body as { status?: typeof load.status };
    if (!status || !['PENDING', 'ASSIGNED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED'].includes(status)) {
      res.status(400).json({ error: 'Valid transport status required.' });
      return;
    }
    if (req.user?.role === 'FARMER' && (load.farmerId !== req.user.sub || status !== 'CANCELLED')) {
      res.status(403).json({ error: 'Farmers can only cancel their own transport loads.' });
      return;
    }
    load.status = status;
    saveStore(store);
    res.json({ load });
  });

  // ---- Reviews ----
  app.get('/api/reviews', (req, res) => {
    const store = loadStore();
    const machineId = typeof req.query.machineId === 'string' ? req.query.machineId : '';
    const reviews = machineId ? store.reviews.filter((r) => r.machineId === machineId) : store.reviews;
    res.json({ reviews });
  });

  app.post('/api/reviews', requireAuth, requireRoles('FARMER', 'ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const { bookingId, rating, comment } = req.body as {
      bookingId?: string;
      rating?: number;
      comment?: string;
    };
    const booking = store.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (req.user?.role !== 'ADMIN' && booking.farmerId !== req.user?.sub) {
      res.status(403).json({ error: 'Only the booking farmer can leave a review.' });
      return;
    }
    if (booking.status !== 'COMPLETED' && booking.status !== 'PAYMENT_RECORDED') {
      res.status(400).json({ error: 'Reviews can only be submitted after work is completed.' });
      return;
    }
    if (booking.reviewId) {
      res.status(409).json({ error: 'This booking has already been reviewed.' });
      return;
    }
    const numRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
    const review = {
      id: `rev-${Date.now()}`,
      bookingId: booking.id,
      machineId: booking.machineId,
      machineName: booking.machineName,
      farmerId: booking.farmerId,
      farmerName: booking.farmerName,
      rating: numRating,
      comment: (comment || '').trim(),
      createdAt: new Date().toISOString(),
    };
    store.reviews.unshift(review);
    booking.reviewId = review.id;

    // Recalculate machine avgRating
    const machine = store.machines.find((m) => m.id === booking.machineId);
    if (machine) {
      const mReviews = store.reviews.filter((r) => r.machineId === machine.id);
      const sum = mReviews.reduce((s, r) => s + r.rating, 0);
      machine.avgRating = Math.round((sum / mReviews.length) * 10) / 10;
      machine.reviewCount = mReviews.length;
    }
    saveStore(store);
    res.status(201).json({ review });
  });

  // ---- Admin ----
  app.get('/api/admin/overview', requireAuth, requireRoles('ADMIN'), (_req, res) => {
    const store = loadStore();
    const revenueRecorded = store.bookings
      .filter((b) => b.status === 'PAYMENT_RECORDED')
      .reduce((sum, b) => sum + b.totalAmount, 0);
    const ffd = packLoadsFFD(store.transportLoads, store.vehicles, 'All');

    res.json({
      counts: {
        users: store.users.length,
        farmers: store.users.filter((u) => u.role === 'FARMER').length,
        machineryOwners: store.users.filter((u) => u.role === 'MACHINERY_OWNER').length,
        vehicleOwners: store.users.filter((u) => u.role === 'VEHICLE_OWNER').length,
        machines: store.machines.length,
        vehicles: store.vehicles.length,
        bookings: store.bookings.length,
        activeBookings: store.bookings.filter((b) => ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS'].includes(b.status)).length,
        transportLoads: store.transportLoads.length,
        revenueRecorded,
        tripsSavedByFFD: ffd.tripsSavedComparedToSolo,
      },
      users: store.users.map(toPublicUser),
      machines: store.machines,
      bookings: store.bookings,
      vehicles: store.vehicles,
    });
  });

  app.patch('/api/admin/users/:id/toggle', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (user.id === req.user?.sub) {
      res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
      return;
    }
    user.active = !user.active;
    saveStore(store);
    res.json({ user: toPublicUser(user) });
  });

  // Return JSON 404 for unknown /api routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Mount Vite dev server or serve built dist/
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist/index.html'));
  if (isProd) {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.use('/src/assets', express.static(path.resolve('src/assets')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgriSync server running on http://localhost:${PORT}`);
  });
}

function cryptoTimingEqual(a: Buffer, b: Buffer): boolean {
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

createApp().catch((err) => {
  console.error('Failed to start AgriSync server:', err);
  process.exit(1);
});
