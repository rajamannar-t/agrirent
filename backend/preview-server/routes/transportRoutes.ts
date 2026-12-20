import { Router } from 'express';
import { DISTRICT_OPTIONS, getDistrictCoordinates } from '../../../frontend/src/shared/locations';
import { packLoadsFFD } from '../../../frontend/src/shared/algorithms';
import type { DistrictName, VehicleType } from '../../../frontend/src/shared/types';
import { requireAuth, requireRoles, type AuthenticatedRequest } from '../middleware/auth';
import { loadStore, saveStore } from '../store';
import { IMG_VEHICLE } from '../seedData';

export const vehicleRoutes = Router();
export const transportRoutes = Router();

function isDistrictName(value: unknown): value is DistrictName {
  return typeof value === 'string' && DISTRICT_OPTIONS.includes(value as DistrictName);
}

vehicleRoutes.get('/', (req, res) => {
  const store = loadStore();
  const district = typeof req.query.district === 'string' ? req.query.district : 'All';
  const vehicles =
    district && district !== 'All'
      ? store.vehicles.filter((v) => v.district === district)
      : store.vehicles;
  res.json({ vehicles });
});

vehicleRoutes.post('/', requireAuth, requireRoles('VEHICLE_OWNER', 'ADMIN'), (req: AuthenticatedRequest, res) => {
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
  if (
    !body.name?.trim() ||
    !body.registrationNumber?.trim() ||
    !Number(body.capacityKg) ||
    !Number(body.ratePerTrip)
  ) {
    res
      .status(400)
      .json({ error: 'Vehicle name, registration number, capacity (kg), and trip rate are required.' });
    return;
  }
  const district: DistrictName = isDistrictName(body.district)
    ? body.district
    : owner?.district || 'Guntur';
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

vehicleRoutes.delete('/:id', requireAuth, requireRoles('VEHICLE_OWNER', 'ADMIN'), (req: AuthenticatedRequest, res) => {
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

transportRoutes.get('/loads', (req, res) => {
  const store = loadStore();
  const district = typeof req.query.district === 'string' ? req.query.district : 'All';
  const loads =
    district && district !== 'All'
      ? store.transportLoads.filter((l) => l.pickupDistrict === district)
      : store.transportLoads;
  res.json({ loads });
});

transportRoutes.post('/loads', requireAuth, requireRoles('FARMER', 'ADMIN'), (req: AuthenticatedRequest, res) => {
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
    pickupDistrict: isDistrictName(body.pickupDistrict)
      ? body.pickupDistrict
      : farmer?.district || 'Guntur',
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

transportRoutes.get('/optimize', (req, res) => {
  const store = loadStore();
  const district = typeof req.query.district === 'string' ? req.query.district : 'All';
  res.json(packLoadsFFD(store.transportLoads, store.vehicles, district));
});

transportRoutes.post('/trips/accept', requireAuth, requireRoles('VEHICLE_OWNER', 'ADMIN'), (req: AuthenticatedRequest, res) => {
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
    res
      .status(409)
      .json({ error: `Combined weight (${totalWeight} kg) exceeds vehicle capacity (${vehicle.capacityKg} kg).` });
    return;
  }
  const assignedTripId = tripId || `trip-${Date.now()}`;
  for (const load of targetLoads) {
    load.status = 'ASSIGNED';
    load.assignedVehicleId = vehicle.id;
    load.assignedTripId = assignedTripId;
    load.estimatedShareCost = Math.max(
      150,
      Math.round((load.weightKg / Math.max(1, totalWeight)) * vehicle.ratePerTrip),
    );
  }
  saveStore(store);
  res.json({ accepted: true, tripId: assignedTripId, assignedCount: targetLoads.length });
});

transportRoutes.patch('/loads/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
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
