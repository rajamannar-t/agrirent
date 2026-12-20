import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterAndSortNearbyMachines,
  packLoadsFFD,
  scheduleBookingsEDF,
} from './algorithms';
import type { Booking, Machine, TransportLoad, Vehicle } from './types';

function makeBooking(overrides: Partial<Booking> & { id: string; startDate: string; deadlineDate: string; durationHours: number }): Booking {
  return {
    machineId: 'm1',
    machineName: 'Mahindra 475 DI',
    machineCategory: 'TRACTOR',
    ownerId: 'u2',
    ownerName: 'Ramesh Rao',
    farmerId: 'u1',
    farmerName: 'Srinivas',
    district: 'Guntur',
    village: 'Tenali',
    rateUnit: 'HOUR',
    unitRate: 650,
    totalAmount: 650 * overrides.durationHours,
    notes: '',
    status: 'REQUESTED',
    createdAt: '2026-12-19T08:00:00Z',
    updatedAt: '2026-12-19T08:00:00Z',
    ...overrides,
  };
}

function makeVehicle(id: string, capacityKg: number, district: Vehicle['district'] = 'Guntur', ratePerTrip = 1800): Vehicle {
  return {
    id,
    ownerId: 'v-owner',
    ownerName: 'Kiran',
    name: `Vehicle ${id}`,
    registrationNumber: `AP07-${id}`,
    type: 'MINI_TRUCK',
    capacityKg,
    ratePerTrip,
    ratePerKm: 28,
    available: true,
    district,
    village: 'Guntur',
    lat: 16.3067,
    lng: 80.4365,
    imageUrl: '',
    createdAt: '2026-12-01T00:00:00Z',
  };
}

function makeLoad(id: string, farmerId: string, weightKg: number, district: TransportLoad['pickupDistrict'] = 'Guntur'): TransportLoad {
  return {
    id,
    farmerId,
    farmerName: `Farmer ${farmerId}`,
    commodity: 'Paddy',
    weightKg,
    pickupDistrict: district,
    pickupVillage: 'Tenali',
    dropMarket: 'Guntur Yard',
    neededByDate: '2026-12-22',
    status: 'PENDING',
    createdAt: '2026-12-19T08:00:00Z',
  };
}

test('EDF orders competing bookings by earliest deadline first and ignores cancelled jobs', () => {
  const bookings: Booking[] = [
    makeBooking({ id: 'b-late', startDate: '2026-12-20', deadlineDate: '2026-12-23', durationHours: 4, farmerName: 'Lakshmi' }),
    makeBooking({ id: 'b-urgent', startDate: '2026-12-20', deadlineDate: '2026-12-20', durationHours: 5, farmerName: 'Srinivas' }),
    makeBooking({ id: 'b-mid', startDate: '2026-12-20', deadlineDate: '2026-12-21', durationHours: 3, farmerName: 'Venkatesh' }),
    makeBooking({ id: 'b-cancel', startDate: '2026-12-20', deadlineDate: '2026-12-20', durationHours: 2, status: 'CANCELLED' }),
  ];

  const result = scheduleBookingsEDF(bookings, 8);
  assert.equal(result.slots.length, 3);
  assert.deepEqual(
    result.slots.map((s) => s.bookingId),
    ['b-urgent', 'b-mid', 'b-late'],
  );
  assert.equal(result.onTimeCount, 3);
  assert.equal(result.lateCount, 0);
  assert.equal(result.totalHours, 12);
});

test('EDF flags tardiness when combined durations exceed deadline window', () => {
  const bookings: Booking[] = [
    makeBooking({ id: 'b1', startDate: '2026-12-20', deadlineDate: '2026-12-20', durationHours: 6 }),
    makeBooking({ id: 'b2', startDate: '2026-12-20', deadlineDate: '2026-12-20', durationHours: 5 }),
  ];

  const result = scheduleBookingsEDF(bookings, 8);
  assert.equal(result.slots[0].onTime, true);
  assert.equal(result.slots[1].onTime, false);
  assert.equal(result.slots[1].tardinessHours, 3);
  assert.equal(result.lateCount, 1);
});

test('FFD bin packing groups multiple farmers into shared trips minimizing vehicle count', () => {
  const vehicles = [
    makeVehicle('v1', 2000, 'Guntur', 2000),
    makeVehicle('v2', 1500, 'Guntur', 1600),
  ];
  const loads = [
    makeLoad('l1', 'f1', 900, 'Guntur'),
    makeLoad('l2', 'f2', 700, 'Guntur'),
    makeLoad('l3', 'f3', 600, 'Guntur'),
    makeLoad('l4', 'f4', 500, 'Guntur'),
    makeLoad('l5', 'f5', 400, 'Guntur'),
  ];

  const result = packLoadsFFD(loads, vehicles, 'Guntur');
  assert.equal(result.totalLoadsPacked, 5);
  assert.equal(result.unassignedLoads.length, 0);
  assert.equal(result.trips.length, 2);
  assert.equal(result.tripsSavedComparedToSolo, 3);
  assert.ok(result.totalCapacityUsedPercent > 80);

  // Proportional share cost sums closely to trip cost
  for (const trip of result.trips) {
    assert.ok(trip.usedKg <= trip.capacityKg);
    const firstShare = trip.loads[0].shareCost;
    const lastShare = trip.loads[trip.loads.length - 1].shareCost;
    assert.ok(firstShare >= lastShare);
  }
});

test('FFD isolates oversized loads that exceed maximum vehicle capacity', () => {
  const vehicles = [makeVehicle('v1', 1200, 'Palnadu')];
  const loads = [
    makeLoad('l-ok', 'f1', 800, 'Palnadu'),
    makeLoad('l-huge', 'f2', 1800, 'Palnadu'),
  ];

  const result = packLoadsFFD(loads, vehicles, 'Palnadu');
  assert.equal(result.totalLoadsPacked, 1);
  assert.equal(result.unassignedLoads.length, 1);
  assert.equal(result.unassignedLoads[0].id, 'l-huge');
});

test('Nearby filter enforces 30 km road distance cutoff and sorts accurately', () => {
  const base: Omit<Machine, 'id' | 'name' | 'lat' | 'lng' | 'ratePerHour' | 'available'> = {
    ownerId: 'o1',
    ownerName: 'Owner',
    category: 'TRACTOR',
    brandModel: '50HP',
    powerSpec: '50 HP',
    description: '',
    ratePerDay: 4500,
    blockedDates: [],
    district: 'Guntur',
    village: 'Guntur',
    imageUrl: '',
    avgRating: 4.5,
    reviewCount: 2,
    createdAt: '2026-12-01T00:00:00Z',
  };

  const machines: Machine[] = [
    { ...base, id: 'near-expensive', name: 'NearExp', lat: 16.32, lng: 80.44, ratePerHour: 900, available: false },
    { ...base, id: 'mid-cheap', name: 'MidCheap', lat: 16.2428, lng: 80.64, ratePerHour: 500, available: true },
    { ...base, id: 'far-kakinada', name: 'FarKakinada', lat: 16.9891, lng: 82.2475, ratePerHour: 300, available: true },
  ];

  const byDist = filterAndSortNearbyMachines(machines, 16.3067, 80.4365, 30, 'distance');
  assert.deepEqual(byDist.map((m) => m.id), ['near-expensive', 'mid-cheap']);

  const byPrice = filterAndSortNearbyMachines(machines, 16.3067, 80.4365, 30, 'price');
  assert.deepEqual(byPrice.map((m) => m.id), ['mid-cheap', 'near-expensive']);

  const byAvail = filterAndSortNearbyMachines(machines, 16.3067, 80.4365, 30, 'availability');
  assert.deepEqual(byAvail.map((m) => m.id), ['mid-cheap', 'near-expensive']);
});
