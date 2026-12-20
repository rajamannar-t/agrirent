export type UserRole = 'FARMER' | 'MACHINERY_OWNER' | 'VEHICLE_OWNER' | 'ADMIN';

export type DistrictName =
  | 'Palnadu'
  | 'Guntur'
  | 'Kakinada'
  | 'Konaseema'
  | 'East Godavari';

export type MachineCategory =
  | 'TRACTOR'
  | 'HARVESTER'
  | 'ROTAVATOR'
  | 'SPRAYER'
  | 'PLANTER'
  | 'THRESHER';

export type VehicleType = 'MINI_TRUCK' | 'TRACTOR_TROLLEY' | 'PICKUP_VAN' | 'LORRY';

export type BookingStatus =
  | 'REQUESTED'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'PAYMENT_RECORDED'
  | 'CANCELLED';

export type TransportLoadStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'CANCELLED';

export interface LocationHub {
  id: string;
  name: string;
  district: DistrictName;
  lat: number;
  lng: number;
  mandal: string;
}

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  district: DistrictName;
  village: string;
  lat: number;
  lng: number;
  active: boolean;
  createdAt: string;
}

export interface Machine {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  category: MachineCategory;
  brandModel: string;
  powerSpec: string;
  description: string;
  ratePerHour: number;
  ratePerDay: number;
  available: boolean;
  blockedDates: string[]; // YYYY-MM-DD
  district: DistrictName;
  village: string;
  lat: number;
  lng: number;
  imageUrl: string;
  avgRating: number;
  reviewCount: number;
  distanceKm?: number;
  durationMinutes?: number;
  distanceSource?: 'openrouteservice' | 'road_estimate';
  createdAt: string;
}

export interface Booking {
  id: string;
  machineId: string;
  machineName: string;
  machineCategory: MachineCategory;
  ownerId: string;
  ownerName: string;
  farmerId: string;
  farmerName: string;
  district: DistrictName;
  village: string;
  startDate: string; // ISO date YYYY-MM-DD
  deadlineDate: string; // ISO date YYYY-MM-DD (used by EDF)
  durationHours: number;
  rateUnit: 'HOUR' | 'DAY';
  unitRate: number;
  totalAmount: number;
  notes: string;
  status: BookingStatus;
  paymentMethod?: 'CASH' | 'UPI' | 'BANK_TRANSFER';
  paymentRecordedAt?: string;
  paymentReference?: string;
  reviewId?: string;
  edfPriorityRank?: number;
  edfScheduledStartHour?: number;
  edfScheduledEndHour?: number;
  edfOnTime?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Vehicle {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  registrationNumber: string;
  type: VehicleType;
  capacityKg: number;
  ratePerTrip: number;
  ratePerKm: number;
  available: boolean;
  district: DistrictName;
  village: string;
  lat: number;
  lng: number;
  imageUrl: string;
  createdAt: string;
}

export interface TransportLoad {
  id: string;
  farmerId: string;
  farmerName: string;
  commodity: string;
  weightKg: number;
  pickupDistrict: DistrictName;
  pickupVillage: string;
  dropMarket: string;
  neededByDate: string;
  status: TransportLoadStatus;
  assignedVehicleId?: string;
  assignedTripId?: string;
  estimatedShareCost?: number;
  createdAt: string;
}

export interface PackedTrip {
  tripId: string;
  vehicleId: string;
  vehicleName: string;
  vehicleOwnerId: string;
  vehicleOwnerName: string;
  vehicleType: VehicleType;
  registrationNumber: string;
  capacityKg: number;
  usedKg: number;
  remainingKg: number;
  utilizationPercent: number;
  totalTripCost: number;
  farmerCount: number;
  district: DistrictName;
  status: 'PROPOSED' | 'ACCEPTED';
  loads: Array<TransportLoad & { shareCost: number }>;
}

export interface FFDOptimizationResult {
  districtFilter: string;
  trips: PackedTrip[];
  unassignedLoads: Array<TransportLoad & { reason: string }>;
  totalLoadsPacked: number;
  totalWeightKg: number;
  totalCapacityUsedPercent: number;
  tripsSavedComparedToSolo: number;
}

export interface EDFScheduleSlot {
  bookingId: string;
  farmerName: string;
  machineName: string;
  priorityOrder: number;
  startDate: string;
  deadlineDate: string;
  durationHours: number;
  scheduledStartOffsetHours: number;
  scheduledEndOffsetHours: number;
  deadlineOffsetHours: number;
  tardinessHours: number;
  onTime: boolean;
  status: BookingStatus;
}

export interface Review {
  id: string;
  bookingId: string;
  machineId: string;
  machineName: string;
  farmerId: string;
  farmerName: string;
  rating: number; // 1..5
  comment: string;
  createdAt: string;
}
