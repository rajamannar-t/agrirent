import type {
  Booking,
  EDFScheduleSlot,
  FFDOptimizationResult,
  Machine,
  PackedTrip,
  TransportLoad,
  Vehicle,
} from './types';
import { estimateDriveMinutes, estimateRoadDistanceKm } from './locations';

/**
 * Earliest Deadline First (EDF) machinery scheduling algorithm.
 * Given active bookings competing for the same machine, orders jobs by ascending
 * deadline date (tie-broken by start date, then shorter duration, then creation time)
 * to minimize maximum lateness across smallholder farmers.
 */
export function scheduleBookingsEDF(
  bookings: Booking[],
  workHoursPerDay = 8,
): {
  slots: EDFScheduleSlot[];
  onTimeCount: number;
  lateCount: number;
  totalHours: number;
} {
  const active = bookings.filter(
    (b) => b.status !== 'CANCELLED' && b.status !== 'PAYMENT_RECORDED' && b.status !== 'COMPLETED',
  );

  if (active.length === 0) {
    return { slots: [], onTimeCount: 0, lateCount: 0, totalHours: 0 };
  }

  const parseDay = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
  };

  const baselineDay = Math.min(...active.map((b) => parseDay(b.startDate)));

  const sorted = [...active].sort((a, b) => {
    const dlDiff = parseDay(a.deadlineDate) - parseDay(b.deadlineDate);
    if (dlDiff !== 0) return dlDiff;
    const stDiff = parseDay(a.startDate) - parseDay(b.startDate);
    if (stDiff !== 0) return stDiff;
    if (a.durationHours !== b.durationHours) return a.durationHours - b.durationHours;
    return a.createdAt.localeCompare(b.createdAt);
  });

  let cursorHour = 0;
  let onTimeCount = 0;
  let lateCount = 0;

  const slots: EDFScheduleSlot[] = sorted.map((booking, index) => {
    const startOffsetDays = Math.max(0, parseDay(booking.startDate) - baselineDay);
    const earliestReleaseHour = startOffsetDays * workHoursPerDay;
    const startHour = Math.max(cursorHour, earliestReleaseHour);
    const endHour = startHour + Math.max(1, booking.durationHours);
    const deadlineDayDiff = Math.max(0, parseDay(booking.deadlineDate) - baselineDay);
    const deadlineOffsetHours = (deadlineDayDiff + 1) * workHoursPerDay;
    const tardinessHours = Math.max(0, endHour - deadlineOffsetHours);
    const onTime = tardinessHours === 0;

    if (onTime) onTimeCount += 1;
    else lateCount += 1;

    cursorHour = endHour;

    return {
      bookingId: booking.id,
      farmerName: booking.farmerName,
      machineName: booking.machineName,
      priorityOrder: index + 1,
      startDate: booking.startDate,
      deadlineDate: booking.deadlineDate,
      durationHours: booking.durationHours,
      scheduledStartOffsetHours: startHour,
      scheduledEndOffsetHours: endHour,
      deadlineOffsetHours,
      tardinessHours,
      onTime,
      status: booking.status,
    };
  });

  return {
    slots,
    onTimeCount,
    lateCount,
    totalHours: cursorHour,
  };
}

/**
 * First Fit Decreasing (FFD) bin-packing algorithm for shared agricultural transport.
 * Sorts pending loads by descending weight, then places each load into the first
 * open trip bin (or assigns a compatible vehicle) with enough remaining capacity.
 * Costs are split proportionally by load weight so small farmers pay only their share.
 */
export function packLoadsFFD(
  loads: TransportLoad[],
  vehicles: Vehicle[],
  districtFilter = 'All',
): FFDOptimizationResult {
  const pendingLoads = loads.filter((l) => {
    if (l.status !== 'PENDING' && l.status !== 'ASSIGNED') return false;
    if (districtFilter !== 'All' && l.pickupDistrict !== districtFilter) return false;
    return true;
  });

  const usableVehicles = vehicles
    .filter((v) => v.available && (districtFilter === 'All' || v.district === districtFilter))
    .sort((a, b) => b.capacityKg - a.capacityKg);

  // Sort loads descending by weight (FFD core step), tie-break by earliest needed date
  const sortedLoads = [...pendingLoads].sort((a, b) => {
    if (b.weightKg !== a.weightKg) return b.weightKg - a.weightKg;
    return a.neededByDate.localeCompare(b.neededByDate);
  });

  interface OpenBin {
    tripId: string;
    vehicle: Vehicle;
    usedKg: number;
    loads: TransportLoad[];
  }

  const openBins: OpenBin[] = [];
  const usedVehicleIds = new Set<string>();
  const unassignedLoads: Array<TransportLoad & { reason: string }> = [];

  for (const load of sortedLoads) {
    // 1. Try existing open bins in the same district first (First Fit)
    const matchingBin = openBins.find(
      (bin) =>
        bin.vehicle.district === load.pickupDistrict &&
        bin.vehicle.capacityKg - bin.usedKg >= load.weightKg,
    );

    if (matchingBin) {
      matchingBin.loads.push(load);
      matchingBin.usedKg += load.weightKg;
      continue;
    }

    // 2. Otherwise open a new bin using the smallest unused vehicle in the same district that fits,
    // or fallback to any available vehicle in the same district with enough capacity
    const candidates = usableVehicles
      .filter((v) => v.district === load.pickupDistrict && v.capacityKg >= load.weightKg)
      .sort((a, b) => {
        const aUsed = usedVehicleIds.has(a.id) ? 1 : 0;
        const bUsed = usedVehicleIds.has(b.id) ? 1 : 0;
        if (aUsed !== bUsed) return aUsed - bUsed;
        return a.capacityKg - b.capacityKg;
      });

    const chosenVehicle = candidates[0];
    if (!chosenVehicle) {
      const maxCap = usableVehicles
        .filter((v) => v.district === load.pickupDistrict)
        .reduce((max, v) => Math.max(max, v.capacityKg), 0);
      unassignedLoads.push({
        ...load,
        reason:
          maxCap === 0
            ? `No available vehicle in ${load.pickupDistrict}`
            : `Load (${load.weightKg} kg) exceeds max vehicle capacity (${maxCap} kg)`,
      });
      continue;
    }

    usedVehicleIds.add(chosenVehicle.id);
    openBins.push({
      tripId: `trip-${load.pickupDistrict.toLowerCase().replace(/\s+/g, '-')}-${openBins.length + 1}`,
      vehicle: chosenVehicle,
      usedKg: load.weightKg,
      loads: [load],
    });
  }

  let totalWeightKg = 0;
  let totalCapacityKg = 0;
  let totalLoadsPacked = 0;

  const trips: PackedTrip[] = openBins.map((bin) => {
    totalWeightKg += bin.usedKg;
    totalCapacityKg += bin.vehicle.capacityKg;
    totalLoadsPacked += bin.loads.length;

    const totalTripCost = Math.round(bin.vehicle.ratePerTrip);
    const loadsWithShare = bin.loads.map((load) => ({
      ...load,
      shareCost: Math.max(150, Math.round((load.weightKg / bin.usedKg) * totalTripCost)),
    }));
    const uniqueFarmers = new Set(bin.loads.map((l) => l.farmerId)).size;
    const allAccepted = bin.loads.every((l) => l.status === 'ASSIGNED');

    return {
      tripId: bin.tripId,
      vehicleId: bin.vehicle.id,
      vehicleName: bin.vehicle.name,
      vehicleOwnerId: bin.vehicle.ownerId,
      vehicleOwnerName: bin.vehicle.ownerName,
      vehicleType: bin.vehicle.type,
      registrationNumber: bin.vehicle.registrationNumber,
      capacityKg: bin.vehicle.capacityKg,
      usedKg: bin.usedKg,
      remainingKg: bin.vehicle.capacityKg - bin.usedKg,
      utilizationPercent: Math.round((bin.usedKg / bin.vehicle.capacityKg) * 1000) / 10,
      totalTripCost,
      farmerCount: uniqueFarmers,
      district: bin.vehicle.district,
      status: allAccepted ? 'ACCEPTED' : 'PROPOSED',
      loads: loadsWithShare,
    };
  });

  trips.sort((a, b) => {
    if (b.farmerCount !== a.farmerCount) return b.farmerCount - a.farmerCount;
    return b.utilizationPercent - a.utilizationPercent;
  });

  const totalCapacityUsedPercent =
    totalCapacityKg > 0 ? Math.round((totalWeightKg / totalCapacityKg) * 1000) / 10 : 0;

  return {
    districtFilter,
    trips,
    unassignedLoads,
    totalLoadsPacked,
    totalWeightKg,
    totalCapacityUsedPercent,
    tripsSavedComparedToSolo: Math.max(0, totalLoadsPacked - trips.length),
  };
}

export type MachineSortOption = 'distance' | 'price' | 'availability';

export function filterAndSortNearbyMachines(
  machines: Machine[],
  originLat: number,
  originLng: number,
  maxDistanceKm = 30,
  sortBy: MachineSortOption = 'distance',
  distanceLookup?: Map<string, { distanceKm: number; durationMinutes: number; source: 'openrouteservice' | 'road_estimate' }>,
): Machine[] {
  const enriched = machines
    .map((machine) => {
      const remote = distanceLookup?.get(machine.id);
      const distanceKm = remote
        ? remote.distanceKm
        : estimateRoadDistanceKm(originLat, originLng, machine.lat, machine.lng);
      const durationMinutes = remote
        ? remote.durationMinutes
        : estimateDriveMinutes(distanceKm);
      const distanceSource = remote ? remote.source : 'road_estimate';
      return { ...machine, distanceKm, durationMinutes, distanceSource };
    })
    .filter((m) => (m.distanceKm ?? 9999) <= maxDistanceKm);

  return enriched.sort((a, b) => {
    if (sortBy === 'price') {
      if (a.ratePerHour !== b.ratePerHour) return a.ratePerHour - b.ratePerHour;
      return (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
    }
    if (sortBy === 'availability') {
      if (a.available !== b.available) return a.available ? -1 : 1;
      return (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
    }
    return (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
  });
}
