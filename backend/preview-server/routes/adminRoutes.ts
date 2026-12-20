import { Router } from 'express';
import { packLoadsFFD } from '../../../frontend/src/shared/algorithms';
import { requireAuth, requireRoles, type AuthenticatedRequest } from '../middleware/auth';
import { loadStore, saveStore, toPublicUser } from '../store';

export const reviewRoutes = Router();
export const adminRoutes = Router();

reviewRoutes.get('/', (req, res) => {
  const store = loadStore();
  const machineId = typeof req.query.machineId === 'string' ? req.query.machineId : '';
  const reviews = machineId ? store.reviews.filter((r) => r.machineId === machineId) : store.reviews;
  res.json({ reviews });
});

reviewRoutes.post('/', requireAuth, requireRoles('FARMER', 'ADMIN'), (req: AuthenticatedRequest, res) => {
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

  const machine = store.machines.find((m) => m.id === booking.machineId);
  if (machine) {
    const mReviews = store.reviews.filter((r) => r.machineId === machine.id);
    machine.avgRating = Math.round((mReviews.reduce((s, r) => s + r.rating, 0) / mReviews.length) * 10) / 10;
    machine.reviewCount = mReviews.length;
  }
  saveStore(store);
  res.status(201).json({ review });
});

adminRoutes.get('/overview', requireAuth, requireRoles('ADMIN'), (_req, res) => {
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
      activeBookings: store.bookings.filter((b) =>
        ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS'].includes(b.status),
      ).length,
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

adminRoutes.patch('/users/:id/toggle', requireAuth, requireRoles('ADMIN'), (req: AuthenticatedRequest, res) => {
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
