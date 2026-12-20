import type { BookingStatus, TransportLoadStatus, UserRole } from '../shared/types';

const BOOKING_LABELS: Record<BookingStatus, { label: string; className: string }> = {
  REQUESTED: { label: 'Requested', className: 'text-amber-700' },
  CONFIRMED: { label: 'Confirmed', className: 'text-emerald-700' },
  IN_PROGRESS: { label: 'In progress', className: 'text-sky-700' },
  COMPLETED: { label: 'Completed', className: 'text-[#1E5C3A]' },
  PAYMENT_RECORDED: { label: 'Paid', className: 'text-[#14231A]' },
  CANCELLED: { label: 'Cancelled', className: 'text-red-700' },
};

export function bookingStatusMeta(status: BookingStatus) {
  return BOOKING_LABELS[status] || { label: status, className: 'text-neutral-600' };
}

export function loadStatusMeta(status: TransportLoadStatus) {
  switch (status) {
    case 'PENDING':
      return { label: 'Waiting for trip', className: 'text-amber-700' };
    case 'ASSIGNED':
      return { label: 'Assigned to vehicle', className: 'text-[#1E5C3A]' };
    case 'IN_TRANSIT':
      return { label: 'In transit', className: 'text-sky-700' };
    case 'DELIVERED':
      return { label: 'Delivered', className: 'text-[#14231A]' };
    case 'CANCELLED':
      return { label: 'Cancelled', className: 'text-red-700' };
  }
}

export function roleLabel(role: UserRole): string {
  switch (role) {
    case 'FARMER':
      return 'Farmer';
    case 'MACHINERY_OWNER':
      return 'Machinery Owner';
    case 'VEHICLE_OWNER':
      return 'Vehicle Owner';
    case 'ADMIN':
      return 'Admin';
  }
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}
