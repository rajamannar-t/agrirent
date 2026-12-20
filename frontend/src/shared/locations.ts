import type { DistrictName, LocationHub } from './types';

export const DISTRICT_OPTIONS: DistrictName[] = [
  'Guntur',
  'Palnadu',
  'Kakinada',
  'Konaseema',
  'East Godavari',
];

export const AP_LOCATION_HUBS: LocationHub[] = [
  { id: 'loc-guntur', name: 'Guntur Town', district: 'Guntur', mandal: 'Guntur', lat: 16.3067, lng: 80.4365 },
  { id: 'loc-tenali', name: 'Tenali', district: 'Guntur', mandal: 'Tenali', lat: 16.2428, lng: 80.6400 },
  { id: 'loc-mangalagiri', name: 'Mangalagiri', district: 'Guntur', mandal: 'Mangalagiri', lat: 16.4307, lng: 80.5680 },
  { id: 'loc-ponnur', name: 'Ponnur', district: 'Guntur', mandal: 'Ponnur', lat: 16.0680, lng: 80.5562 },
  { id: 'loc-narasaraopet', name: 'Narasaraopet', district: 'Palnadu', mandal: 'Narasaraopet', lat: 16.2359, lng: 80.0490 },
  { id: 'loc-chilakaluripet', name: 'Chilakaluripet', district: 'Palnadu', mandal: 'Chilakaluripet', lat: 16.0892, lng: 80.1672 },
  { id: 'loc-sattenapalle', name: 'Sattenapalle', district: 'Palnadu', mandal: 'Sattenapalle', lat: 16.3960, lng: 80.1510 },
  { id: 'loc-macherla', name: 'Macherla', district: 'Palnadu', mandal: 'Macherla', lat: 16.4760, lng: 79.4394 },
  { id: 'loc-kakinada', name: 'Kakinada Rural', district: 'Kakinada', mandal: 'Kakinada', lat: 16.9891, lng: 82.2475 },
  { id: 'loc-samalkota', name: 'Samalkota', district: 'Kakinada', mandal: 'Samalkota', lat: 17.0531, lng: 82.1763 },
  { id: 'loc-peddapuram', name: 'Peddapuram', district: 'Kakinada', mandal: 'Peddapuram', lat: 17.0772, lng: 82.1380 },
  { id: 'loc-pithapuram', name: 'Pithapuram', district: 'Kakinada', mandal: 'Pithapuram', lat: 17.1167, lng: 82.2535 },
  { id: 'loc-amalapuram', name: 'Amalapuram', district: 'Konaseema', mandal: 'Amalapuram', lat: 16.5787, lng: 82.0061 },
  { id: 'loc-ravulapalem', name: 'Ravulapalem', district: 'Konaseema', mandal: 'Ravulapalem', lat: 16.7621, lng: 81.8405 },
  { id: 'loc-razolu', name: 'Razole', district: 'Konaseema', mandal: 'Razole', lat: 16.4737, lng: 81.8351 },
  { id: 'loc-mandapeta', name: 'Mandapeta', district: 'Konaseema', mandal: 'Mandapeta', lat: 16.8632, lng: 81.9293 },
  { id: 'loc-rajahmundry', name: 'Rajahmundry', district: 'East Godavari', mandal: 'Rajahmundry', lat: 17.0005, lng: 81.8040 },
  { id: 'loc-kovvur', name: 'Kovvur', district: 'East Godavari', mandal: 'Kovvur', lat: 17.0156, lng: 81.7279 },
  { id: 'loc-rajanagaram', name: 'Rajanagaram', district: 'East Godavari', mandal: 'Rajanagaram', lat: 17.0793, lng: 81.9082 },
  { id: 'loc-korukonda', name: 'Korukonda', district: 'East Godavari', mandal: 'Korukonda', lat: 17.1631, lng: 81.8256 },
];

export function getDistrictCoordinates(district: DistrictName): { lat: number; lng: number } {
  const match = AP_LOCATION_HUBS.find((hub) => hub.district === district);
  return match ? { lat: match.lat, lng: match.lng } : { lat: 16.3067, lng: 80.4365 };
}

/**
 * Great-circle Haversine distance multiplied by a rural AP road-winding factor (1.28)
 * used as a deterministic fallback when OPENROUTESERVICE_API_KEY is not configured.
 */
export function estimateRoadDistanceKm(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  windingFactor = 1.28,
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(toLat - fromLat);
  const dLng = toRad(toLng - fromLng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(fromLat)) * Math.cos(toRad(toLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = R * c;
  return Math.round(straightKm * windingFactor * 10) / 10;
}

export function estimateDriveMinutes(roadDistanceKm: number): number {
  // Average rural Andhra Pradesh tractor/pickup speed ~32 km/h
  if (roadDistanceKm <= 0) return 0;
  return Math.max(4, Math.round((roadDistanceKm / 32) * 60));
}
