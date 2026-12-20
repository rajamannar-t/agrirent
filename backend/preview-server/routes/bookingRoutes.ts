import { Router } from 'express';
import { scheduleBookingsEDF } from '../../../frontend/src/shared/algorithms';
import type { BookingStatus } from '../../../frontend/src/shared/types';
import { requireAuth, requireRoles, type AuthenticatedRequest } from '../middleware/auth';
import { loadStore, saveStore } from '../store';

const router = Router();

const VALID_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  REQUESTED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: ['PAYMENT_RECORDED'],
  PAYMENT_RECORDED: [],
  CANCELLED: [],
};

router.get('/schedule/edf/:machineId', (req, res) => {
  const store = loadStore();
  const machine = store.machines.find((m) => m.id === req.params.machineId);
  if (!machine) {
    res.status(404).json({ error: 'Machine not found.' });
    return;
  }
  const schedule = scheduleBookingsEDF(
    store.bookings.filter((b) => b.machineId === machine.id),
    8,
  );
  res.json({
    machineId: machine.id,
    machineName: machine.name,
    algorithm: 'Earliest Deadline First (EDF)',
    workHoursPerDay: 8,
    ...schedule,
  });
});

router.get('/schedule/edf', (_req, res) => {
  const store = loadStore();
  const grouped = store.machines
    .map((m) => {
      const result = scheduleBookingsEDF(
        store.bookings.filter((b) => b.machineId === m.id),
        8,
      );
      return {
        machineId: m.id,
        machineName: m.name,
        district: m.district,
        ownerName: m.ownerName,
        ...result,
      };
    })
    .filter((g) => g.slots.length > 0);
  res.json({ schedules: grouped });
});

router.get('/', requireAuth, (req: AuthenticatedRequest, res) => {
  const store = loadStore();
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

router.post('/', requireAuth, requireRoles('FARMER', 'ADMIN'), (req: AuthenticatedRequest, res) => {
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

router.patch('/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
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

export const bookingRoutes = router;
