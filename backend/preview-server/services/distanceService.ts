import { estimateDriveMinutes, estimateRoadDistanceKm } from '../../../frontend/src/shared/locations';
import { ENV } from '../config/env';

export interface DistanceEntry {
  distanceKm: number;
  durationMinutes: number;
  source: 'openrouteservice' | 'road_estimate';
}

export async function getRoadDistanceMatrix(
  originLat: number,
  originLng: number,
  targets: Array<{ id: string; lat: number; lng: number }>,
): Promise<Map<string, DistanceEntry>> {
  const lookup = new Map<string, DistanceEntry>();

  if (ENV.ORS_API_KEY && targets.length > 0) {
    try {
      const locations = [[originLng, originLat], ...targets.map((t) => [t.lng, t.lat])];
      const response = await fetch('https://api.openrouteservice.org/v2/matrix/driving-car', {
        method: 'POST',
        headers: {
          Authorization: ENV.ORS_API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          locations,
          sources: [0],
          destinations: targets.map((_, idx) => idx + 1),
          metrics: ['distance', 'duration'],
          units: 'km',
        }),
        signal: AbortSignal.timeout(4500),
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
                durationMinutes:
                  typeof sec === 'number' ? Math.max(4, Math.round(sec / 60)) : estimateDriveMinutes(km),
                source: 'openrouteservice',
              });
            }
          });
          return lookup;
        }
      }
    } catch {
      // Fallback below keeps search operational when external routing is unavailable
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
