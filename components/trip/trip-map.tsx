'use client';

import * as React from 'react';
import type { TripStop } from '@/lib/supabase/types';
import { TRAVEL_MODE_CONFIG } from '@/lib/route/geo';

interface TripMapProps {
  stops: TripStop[];
}

export default function TripMap({ stops }: TripMapProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<unknown>(null);
  const [mapError, setMapError] = React.useState(false);

  const geoStops = React.useMemo(
    () =>
      [...stops]
        .sort((a, b) => a.position - b.position)
        .filter(
          (s): s is TripStop & { lat: number; lng: number } => s.lat !== null && s.lng !== null
        ),
    [stops]
  );

  React.useEffect(() => {
    if (!containerRef.current || geoStops.length === 0) return;

    let cancelled = false;
    let mapInstance: import('leaflet').Map | null = null;

    (async () => {
      try {
        const L = (await import('leaflet')).default;
        if (cancelled || !containerRef.current) return;

        // Clean up any previous instance
        if (mapRef.current) {
          (mapRef.current as import('leaflet').Map).remove();
          mapRef.current = null;
        }

        const map = L.map(containerRef.current, {
          scrollWheelZoom: false,
        });
        mapInstance = map;
        mapRef.current = map;

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 18,
        }).addTo(map);

        const bounds: [number, number][] = [];

        geoStops.forEach((stop, idx) => {
          const latlng: [number, number] = [stop.lat, stop.lng];
          bounds.push(latlng);

          L.circleMarker(latlng, {
            radius: 8,
            color: '#ffffff',
            weight: 2,
            fillColor: idx === 0 ? '#0d9488' : idx === geoStops.length - 1 ? '#e11d48' : '#0f172a',
            fillOpacity: 1,
          })
            .bindPopup(`<strong>${idx + 1}. ${stop.name}</strong>`)
            .addTo(map);

          if (idx > 0) {
            const prev = geoStops[idx - 1];
            const cfg = TRAVEL_MODE_CONFIG[stop.arrive_mode ?? 'car'];
            L.polyline(
              [
                [prev.lat, prev.lng],
                [stop.lat, stop.lng],
              ],
              {
                color: cfg.color,
                weight: 4,
                opacity: 0.85,
                dashArray: cfg.dashArray,
              }
            ).addTo(map);
          }
        });

        if (bounds.length === 1) {
          map.setView(bounds[0], 11);
        } else if (bounds.length > 1) {
          map.fitBounds(bounds, { padding: [32, 32] });
        }
      } catch {
        setMapError(true);
      }
    })();

    return () => {
      cancelled = true;
      if (mapInstance) {
        mapInstance.remove();
        mapRef.current = null;
      }
    };
  }, [geoStops]);

  if (geoStops.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-border bg-muted/30 text-xs text-muted-foreground">
        Add coordinates (via place search) to stops to view the interactive route map.
      </div>
    );
  }

  if (mapError) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl border border-border bg-muted/30 text-xs text-muted-foreground">
        Map tiles unavailable right now. Your route timeline below still works offline.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <link
        rel="stylesheet"
        href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
        crossOrigin=""
      />
      <div ref={containerRef} className="h-56 sm:h-64 w-full z-0" />
    </div>
  );
}
