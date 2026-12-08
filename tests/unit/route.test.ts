import { describe, it, expect } from 'vitest';
import {
  haversineKm,
  estimateLegMetrics,
  insertStopPure,
  reorderStopsPure,
  type RouteStopLike,
} from '@/lib/route/geo';

describe('Route logic: stop insert, reorder, leg-mode inheritance, estimates', () => {
  const baseStops: RouteStopLike[] = [
    { id: 'delhi', position: 0, name: 'Delhi', lat: 28.6139, lng: 77.209, arrive_mode: null },
    { id: 'jaipur', position: 1, name: 'Jaipur', lat: 26.9124, lng: 75.7873, arrive_mode: 'train' },
    { id: 'pushkar', position: 2, name: 'Pushkar', lat: 26.4897, lng: 74.5511, arrive_mode: 'car' },
    { id: 'udaipur', position: 3, name: 'Udaipur', lat: 24.5854, lng: 73.7125, arrive_mode: 'bus' },
  ];

  it('inserts Ajmer between Jaipur and Pushkar inheriting cab/car mode while Pushkar keeps its own mode', () => {
    const updated = insertStopPure(baseStops, 2, {
      id: 'ajmer',
      name: 'Ajmer',
      lat: 26.4499,
      lng: 74.6399,
    });
    expect(updated.map((s) => s.name)).toEqual(['Delhi', 'Jaipur', 'Ajmer', 'Pushkar', 'Udaipur']);
    expect(updated[0].arrive_mode).toBeNull();
    expect(updated[1].arrive_mode).toBe('train');
    expect(updated[2].arrive_mode).toBe('car');
    expect(updated[3].arrive_mode).toBe('car');
    expect(updated[4].arrive_mode).toBe('bus');
  });

  it('reorders stops atomically and clears arrive_mode on new origin', () => {
    const reordered = reorderStopsPure(baseStops, ['jaipur', 'delhi', 'pushkar', 'udaipur']);
    expect(reordered[0]).toMatchObject({ id: 'jaipur', position: 0, arrive_mode: null });
    expect(reordered[1]).toMatchObject({ id: 'delhi', position: 1, arrive_mode: 'car' });
  });

  it('computes Haversine distance and travel-time estimates', () => {
    const km = haversineKm(28.6139, 77.209, 26.9124, 75.7873);
    expect(km).toBeGreaterThan(220);
    expect(km).toBeLessThan(260);
    const est = estimateLegMetrics(baseStops[0], baseStops[1], 'train');
    expect(est).not.toBeNull();
    expect(est!.durationMinutes).toBeGreaterThan(150);
  });
});
