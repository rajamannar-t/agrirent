import { Router } from 'express';
import {
  DISTRICT_OPTIONS,
  estimateDriveMinutes,
  estimateRoadDistanceKm,
  getDistrictCoordinates,
} from '../../../frontend/src/shared/locations';
import {
  filterAndSortNearbyMachines,
  scheduleBookingsEDF,
  type MachineSortOption,
} from '../../../frontend/src/shared/algorithms';
import type { DistrictName, MachineCategory } from '../../../frontend/src/shared/types';
import { ENV } from '../config/env';
import { requireAuth, requireRoles, type AuthenticatedRequest } from '../middleware/auth';
import { getRoadDistanceMatrix } from '../services/distanceService';
import { loadStore, saveStore } from '../store';
import { IMG_HARVESTER, IMG_ROTAVATOR, IMG_TRACTOR } from '../seedData';

const router = Router();

function isDistrictName(value: unknown): value is DistrictName {
  return typeof value === 'string' && DISTRICT_OPTIONS.includes(value as DistrictName);
}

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

router.get('/', async (req, res) => {
  const store = loadStore();
  const district = typeof req.query.district === 'string' ? req.query.district : 'Guntur';
  const category = typeof req.query.category === 'string' ? req.query.category : 'ALL';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const maxKm = Math.min(200, Math.max(1, Number(req.query.maxKm) || ENV.MAX_SEARCH_RADIUS_KM));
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
    const enriched = baseList.map((m) => {
      const distanceKm = estimateRoadDistanceKm(origin.lat, origin.lng, m.lat, m.lng);
      return {
        ...m,
        distanceKm,
        durationMinutes: estimateDriveMinutes(distanceKm),
        distanceSource: 'road_estimate' as const,
      };
    });
    res.json({
      machines: enriched,
      radiusKm: allMode ? null : maxKm,
      originDistrict: district,
      routingSource: ENV.ORS_API_KEY ? 'openrouteservice' : 'road_estimate',
    });
    return;
  }

  const hubCoords = isDistrictName(district)
    ? getDistrictCoordinates(district)
    : { lat: 16.3067, lng: 80.4365 };
  const lat =
    Number.isFinite(Number(req.query.lat)) && req.query.lat !== undefined
      ? Number(req.query.lat)
      : hubCoords.lat;
  const lng =
    Number.isFinite(Number(req.query.lng)) && req.query.lng !== undefined
      ? Number(req.query.lng)
      : hubCoords.lng;

  const distanceMap = await getRoadDistanceMatrix(
    lat,
    lng,
    baseList.map((m) => ({ id: m.id, lat: m.lat, lng: m.lng })),
  );

  const machines = filterAndSortNearbyMachines(baseList, lat, lng, maxKm, sortBy, distanceMap);
  const routingSource =
    machines[0]?.distanceSource || (ENV.ORS_API_KEY ? 'openrouteservice' : 'road_estimate');

  res.json({
    machines,
    radiusKm: maxKm,
    originDistrict: district,
    origin: { lat, lng },
    routingSource,
  });
});

router.get('/mine', requireAuth, requireRoles('MACHINERY_OWNER', 'ADMIN'), (req: AuthenticatedRequest, res) => {
  const store = loadStore();
  const list =
    req.user?.role === 'ADMIN'
      ? store.machines
      : store.machines.filter((m) => m.ownerId === req.user?.sub);
  res.json({ machines: list });
});

router.get('/:id', (req, res) => {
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

router.post('/', requireAuth, requireRoles('MACHINERY_OWNER', 'ADMIN'), (req: AuthenticatedRequest, res) => {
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
  const district: DistrictName = isDistrictName(body.district)
    ? body.district
    : owner?.district || 'Guntur';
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

router.put('/:id', requireAuth, requireRoles('MACHINERY_OWNER', 'ADMIN'), (req: AuthenticatedRequest, res) => {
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

router.delete('/:id', requireAuth, requireRoles('MACHINERY_OWNER', 'ADMIN'), (req: AuthenticatedRequest, res) => {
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

export const machineRoutes = router;
