export type TravelMode = 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'walk';

export interface RouteStopLike {
  id: string;
  position: number;
  name: string;
  lat: number | null;
  lng: number | null;
  arrive_mode: TravelMode | null;
}

export const TRAVEL_MODE_CONFIG: Record<
  TravelMode,
  { label: string; avgSpeedKmh: number; color: string; dashArray?: string }
> = {
  car: { label: 'Car / Cab', avgSpeedKmh: 55, color: '#0d9488' },
  bus: { label: 'Bus', avgSpeedKmh: 45, color: '#d97706', dashArray: '6 4' },
  train: { label: 'Train', avgSpeedKmh: 75, color: '#2563eb', dashArray: '10 4' },
  flight: { label: 'Flight', avgSpeedKmh: 650, color: '#7c3aed', dashArray: '3 6' },
  bike: { label: 'Bike / Scooter', avgSpeedKmh: 38, color: '#ea580c' },
  walk: { label: 'Walk', avgSpeedKmh: 4.5, color: '#16a34a', dashArray: '2 4' },
};

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function estimateLegMetrics(
  from: Pick<RouteStopLike, 'lat' | 'lng'>,
  to: Pick<RouteStopLike, 'lat' | 'lng'>,
  mode: TravelMode | null
): { distanceKm: number; durationMinutes: number } | null {
  if (from.lat == null || from.lng == null || to.lat == null || to.lng == null) {
    return null;
  }
  const distanceKm = haversineKm(from.lat, from.lng, to.lat, to.lng);
  const speed = TRAVEL_MODE_CONFIG[mode ?? 'car'].avgSpeedKmh;
  const durationMinutes = Math.max(1, Math.round((distanceKm / speed) * 60));
  return { distanceKm, durationMinutes };
}

export function formatDurationMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/**
 * Pure helper mirroring the DB insert_stop_at RPC:
 * Inserting a stop at `position` splits the leg arriving at the stop currently
 * at `position`. The new stop inherits that leg's `arrive_mode`, and the
 * following stop keeps its own `arrive_mode`.
 */
export function insertStopPure<T extends RouteStopLike>(
  stops: T[],
  position: number,
  newStopData: Omit<T, 'position' | 'arrive_mode'>
): T[] {
  const sorted = [...stops].sort((a, b) => a.position - b.position);
  if (position < 0 || position > sorted.length) {
    throw new Error('Position out of range');
  }

  const inheritedMode: TravelMode | null =
    position === 0
      ? null
      : position < sorted.length
        ? sorted[position].arrive_mode ?? 'car'
        : 'car';

  const result: T[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i === position) {
      result.push({
        ...newStopData,
        position,
        arrive_mode: inheritedMode,
      } as T);
    }
    const existing = sorted[i];
    const newPos = i >= position ? i + 1 : i;
    result.push({
      ...existing,
      position: newPos,
      arrive_mode:
        newPos === 0 ? null : existing.arrive_mode ?? 'car',
    });
  }

  if (position === sorted.length) {
    result.push({
      ...newStopData,
      position,
      arrive_mode: inheritedMode,
    } as T);
  }

  return result;
}

/**
 * Pure helper mirroring reorder_stops RPC.
 */
export function reorderStopsPure<T extends RouteStopLike>(stops: T[], orderedIds: string[]): T[] {
  if (orderedIds.length !== stops.length) {
    throw new Error('Must include all stops');
  }
  const byId = new Map(stops.map((s) => [s.id, s]));
  return orderedIds.map((id, idx) => {
    const s = byId.get(id);
    if (!s) throw new Error(`Unknown stop id: ${id}`);
    return {
      ...s,
      position: idx,
      arrive_mode: idx === 0 ? null : s.arrive_mode ?? 'car',
    };
  });
}
