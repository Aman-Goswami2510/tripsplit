'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { m } from 'motion/react';
import { MOTION_DURATION, MOTION_EASE, PHYSICAL_SPRING } from '@/lib/motion';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Car,
  Bus,
  Train,
  Plane,
  Bike,
  Footprints,
  Plus,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Pencil,
  Trash2,
  Sparkles,
  AlertTriangle,
  Clock,
  MapPin,
} from 'lucide-react';
import type { Trip, TripStop } from '@/lib/supabase/types';
import {
  TRAVEL_MODE_CONFIG,
  estimateLegMetrics,
  formatDurationMinutes,
  type TravelMode,
} from '@/lib/route/geo';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SheetDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/providers';

const TripMap = dynamic(() => import('./trip-map'), {
  ssr: false,
  loading: () => (
    <div className="h-56 sm:h-64 w-full animate-pulse rounded-2xl bg-muted" />
  ),
});

const MODE_ICONS: Record<TravelMode, React.ComponentType<{ className?: string }>> = {
  car: Car,
  bus: Bus,
  train: Train,
  flight: Plane,
  bike: Bike,
  walk: Footprints,
};

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface RouteTabProps {
  trip: Trip;
  stops: TripStop[];
  onRefresh: () => void;
  onConflict: () => void;
}

function toLocalInputValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function RouteTab({ trip, stops, onRefresh, onConflict }: RouteTabProps) {
  const { toast } = useToast();
  const isClosed = trip.status === 'closed';

  const sortedStops = React.useMemo(
    () => [...stops].sort((a, b) => a.position - b.position),
    [stops]
  );

  // Dialog state for Add / Insert / Edit
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingStop, setEditingStop] = React.useState<TripStop | null>(null);
  const [insertPos, setInsertPos] = React.useState<number>(0);

  const [name, setName] = React.useState('');
  const [lat, setLat] = React.useState<number | null>(null);
  const [lng, setLng] = React.useState<number | null>(null);
  const [arrivalAt, setArrivalAt] = React.useState('');
  const [departureAt, setDepartureAt] = React.useState('');
  const [stayMinutes, setStayMinutes] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  // Nominatim search
  const [searchResults, setSearchResults] = React.useState<NominatimResult[]>([]);
  const [searchingPlace, setSearchingPlace] = React.useState(false);

  // AI tips
  const [tipsByStop, setTipsByStop] = React.useState<Record<string, string[]>>({});
  const [loadingTipsFor, setLoadingTipsFor] = React.useState<string | null>(null);

  // Delete confirm
  const [confirmDeleteStop, setConfirmDeleteStop] = React.useState<TripStop | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  React.useEffect(() => {
    if (!dialogOpen || name.trim().length < 3) {
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingPlace(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=4&q=${encodeURIComponent(
            name.trim()
          )}`,
          { headers: { Accept: 'application/json' } }
        );
        if (res.ok) {
          const data = (await res.json()) as NominatimResult[];
          setSearchResults(data);
        }
      } catch {
        // Manual fallback works without Nominatim
      } finally {
        setSearchingPlace(false);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [dialogOpen, name]);

  const openInsertAt = (pos: number) => {
    setEditingStop(null);
    setInsertPos(pos);
    setName('');
    setLat(null);
    setLng(null);
    setArrivalAt('');
    setDepartureAt('');
    setStayMinutes('');
    setNotes('');
    setSearchResults([]);
    setDialogOpen(true);
  };

  const openEdit = (stop: TripStop) => {
    setEditingStop(stop);
    setInsertPos(stop.position);
    setName(stop.name);
    setLat(stop.lat);
    setLng(stop.lng);
    setArrivalAt(toLocalInputValue(stop.arrival_at));
    setDepartureAt(toLocalInputValue(stop.departure_at));
    setStayMinutes(stop.stay_minutes != null ? String(stop.stay_minutes) : '');
    setNotes(stop.notes ?? '');
    setSearchResults([]);
    setDialogOpen(true);
  };

  const handleSaveStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast('Stop name is required', 'error');
      return;
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const arrIso = arrivalAt ? new Date(arrivalAt).toISOString() : null;
      const depIso = departureAt ? new Date(departureAt).toISOString() : null;
      const stayInt = stayMinutes.trim() ? parseInt(stayMinutes, 10) : null;

      if (editingStop) {
        const { data, error } = await supabase
          .from('stops')
          .update({
            name: name.trim(),
            lat,
            lng,
            arrival_at: arrIso,
            departure_at: depIso,
            stay_minutes: Number.isFinite(stayInt) ? stayInt : null,
            notes: notes.trim(),
            version: editingStop.version + 1,
          })
          .eq('id', editingStop.id)
          .eq('version', editingStop.version)
          .select();
        if (error) throw error;
        if (!data || data.length === 0) {
          onConflict();
          setDialogOpen(false);
          return;
        }
        toast('Stop updated', 'success');
      } else {
        const { error } = await supabase.rpc('insert_stop_at', {
          p_trip_id: trip.id,
          p_position: insertPos,
          p_name: name.trim(),
          p_lat: lat,
          p_lng: lng,
          p_arrival_at: arrIso,
          p_departure_at: depIso,
          p_stay_minutes: Number.isFinite(stayInt) ? stayInt : null,
          p_notes: notes.trim(),
        });
        if (error) throw error;
        toast('Stop added to route', 'success');
      }
      setDialogOpen(false);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save stop', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleModeChange = async (stop: TripStop, mode: TravelMode) => {
    if (isClosed) return;
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('stops')
        .update({ arrive_mode: mode, version: stop.version + 1 })
        .eq('id', stop.id)
        .eq('version', stop.version)
        .select();
      if (error) throw error;
      if (!data || data.length === 0) {
        onConflict();
        return;
      }
      toast(`Leg updated to ${TRAVEL_MODE_CONFIG[mode].label}`, 'success');
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update travel mode', 'error');
    }
  };

  const handleReorder = async (newOrder: TripStop[]) => {
    if (isClosed) return;
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('reorder_stops', {
        p_trip_id: trip.id,
        p_ordered_ids: newOrder.map((s) => s.id),
      });
      if (error) throw error;
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to reorder stops', 'error');
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = sortedStops.findIndex((s) => s.id === active.id);
    const newIndex = sortedStops.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(sortedStops, oldIndex, newIndex);
    handleReorder(reordered);
  };

  const moveStop = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sortedStops.length) return;
    handleReorder(arrayMove(sortedStops, index, target));
  };

  const handleDeleteStop = async () => {
    if (!confirmDeleteStop) return;
    try {
      const supabase = createClient();
      const { error } = await supabase.from('stops').delete().eq('id', confirmDeleteStop.id);
      if (error) throw error;
      // Re-index remaining stops
      const remaining = sortedStops.filter((s) => s.id !== confirmDeleteStop.id);
      if (remaining.length > 0) {
        await supabase.rpc('reorder_stops', {
          p_trip_id: trip.id,
          p_ordered_ids: remaining.map((s) => s.id),
        });
      }
      toast('Stop removed', 'success');
      setConfirmDeleteStop(null);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete stop', 'error');
    }
  };

  const fetchAiTips = async (stop: TripStop) => {
    setLoadingTipsFor(stop.id);
    try {
      const res = await fetch('/api/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stopName: stop.name, tripId: trip.id }),
      });
      if (res.ok) {
        const data = (await res.json()) as { suggestions: string[] };
        setTipsByStop((prev) => ({ ...prev, [stop.id]: data.suggestions }));
      }
    } catch {
      toast('Could not load suggestions', 'error');
    } finally {
      setLoadingTipsFor(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Map */}
      <TripMap stops={sortedStops} />

      {/* Header + Add Stop */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Route Timeline</h2>
          <p className="text-xs text-muted-foreground">
            {sortedStops.length} stops • Drag or use arrows to reorder
          </p>
        </div>
        {!isClosed && (
          <Button size="sm" onClick={() => openInsertAt(sortedStops.length)}>
            <Plus className="h-4 w-4" />
            Add stop
          </Button>
        )}
      </div>

      {/* Vertical Timeline */}
      {sortedStops.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No stops yet. Add your origin and destination to start planning.
          </CardContent>
        </Card>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={sortedStops.map((s) => s.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-1">
              {sortedStops.map((stop, idx) => {
                const prev = idx > 0 ? sortedStops[idx - 1] : null;
                const legMetrics = prev
                  ? estimateLegMetrics(prev, stop, stop.arrive_mode)
                  : null;

                // Overlap check
                const hasOverlap =
                  (stop.arrival_at &&
                    stop.departure_at &&
                    new Date(stop.departure_at) < new Date(stop.arrival_at)) ||
                  (prev?.departure_at &&
                    stop.arrival_at &&
                    new Date(stop.arrival_at) < new Date(prev.departure_at));

                return (
                  <React.Fragment key={stop.id}>
                    {idx > 0 && (
                      <div className="relative flex flex-col items-start pl-5 py-2">
                        <svg
                          aria-hidden="true"
                          className="absolute left-[27px] top-0 bottom-0 h-full w-1 overflow-visible"
                        >
                          <line
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="100%"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeDasharray="5 5"
                            className="text-primary/50 animate-dash-flow"
                          />
                        </svg>
                        <div className="relative z-10 ml-5 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card/95 backdrop-blur-xs px-3 py-1.5 shadow-2xs">
                          {(Object.keys(TRAVEL_MODE_CONFIG) as TravelMode[]).map((mode) => {
                            const Icon = MODE_ICONS[mode];
                            const active = (stop.arrive_mode ?? 'car') === mode;
                            return (
                              <button
                                key={mode}
                                type="button"
                                disabled={isClosed}
                                onClick={() => handleModeChange(stop, mode)}
                                title={TRAVEL_MODE_CONFIG[mode].label}
                                aria-label={`Set travel mode to ${TRAVEL_MODE_CONFIG[mode].label}`}
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:bg-muted'
                                }`}
                              >
                                {active ? (
                                  <m.span
                                    animate={{ x: [0, 2, 0] }}
                                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                                    className="inline-flex"
                                  >
                                    <Icon className="h-3.5 w-3.5" />
                                  </m.span>
                                ) : (
                                  <Icon className="h-3.5 w-3.5" />
                                )}
                                {active && <span>{TRAVEL_MODE_CONFIG[mode].label}</span>}
                              </button>
                            );
                          })}
                          {legMetrics && (
                            <span className="ml-1 text-[11px] font-medium text-muted-foreground">
                              ~{legMetrics.distanceKm} km · ~{formatDurationMinutes(legMetrics.durationMinutes)} (estimate)
                            </span>
                          )}
                          {!isClosed && (
                            <button
                              type="button"
                              onClick={() => openInsertAt(idx)}
                              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-dashed border-primary/40 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" /> Insert stop here
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <SortableStopCard
                      stop={stop}
                      idx={idx}
                      total={sortedStops.length}
                      isClosed={isClosed}
                      hasOverlap={Boolean(hasOverlap)}
                      tips={tipsByStop[stop.id]}
                      loadingTips={loadingTipsFor === stop.id}
                      onEdit={() => openEdit(stop)}
                      onDelete={() => setConfirmDeleteStop(stop)}
                      onMoveUp={() => moveStop(idx, -1)}
                      onMoveDown={() => moveStop(idx, 1)}
                      onFetchTips={() => fetchAiTips(stop)}
                    />
                  </React.Fragment>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* Add / Edit Stop Dialog */}
      <SheetDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingStop ? `Edit ${editingStop.name}` : 'Add Route Stop'}
        description="Search for a place or type any city/stop name manually."
      >
        <form onSubmit={handleSaveStop} className="space-y-4">
          <div className="space-y-1.5 relative">
            <label htmlFor="stop-name" className="text-xs font-semibold">
              Place / Stop Name
            </label>
            <Input
              id="stop-name"
              placeholder="e.g. Ajmer"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setLat(null);
                setLng(null);
              }}
              required
            />
            {searchingPlace && (
              <p className="text-[11px] text-muted-foreground">Searching OpenStreetMap...</p>
            )}
            {searchResults.length > 0 && (
              <div className="rounded-xl border border-border bg-card shadow-md divide-y divide-border max-h-40 overflow-y-auto">
                {searchResults.map((r) => (
                  <button
                    key={r.place_id}
                    type="button"
                    onClick={() => {
                      setName(r.display_name.split(',')[0].trim());
                      setLat(parseFloat(r.lat));
                      setLng(parseFloat(r.lon));
                      setSearchResults([]);
                    }}
                    className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs hover:bg-muted cursor-pointer"
                  >
                    <MapPin className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                    <span className="line-clamp-2">{r.display_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="stop-arr" className="text-xs font-semibold">
                Arrival (optional)
              </label>
              <Input
                id="stop-arr"
                type="datetime-local"
                value={arrivalAt}
                onChange={(e) => setArrivalAt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="stop-dep" className="text-xs font-semibold">
                Departure (optional)
              </label>
              <Input
                id="stop-dep"
                type="datetime-local"
                value={departureAt}
                onChange={(e) => setDepartureAt(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="stop-stay" className="text-xs font-semibold">
              Stay duration in minutes (optional)
            </label>
            <Input
              id="stop-stay"
              type="number"
              min={0}
              placeholder="e.g. 240"
              value={stayMinutes}
              onChange={(e) => setStayMinutes(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="stop-notes" className="text-xs font-semibold">
              Notes (optional)
            </label>
            <Textarea
              id="stop-notes"
              placeholder="Train number, hotel check-in, meetup point..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full" size="lg" disabled={saving}>
            {saving ? 'Saving...' : editingStop ? 'Save Changes' : 'Add Stop'}
          </Button>
        </form>
      </SheetDialog>

      {/* Delete Confirm Dialog */}
      <SheetDialog
        open={Boolean(confirmDeleteStop)}
        onClose={() => setConfirmDeleteStop(null)}
        title="Remove stop?"
        description={`Remove "${confirmDeleteStop?.name}" from the route? Linked expenses will remain intact.`}
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmDeleteStop(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDeleteStop}>
            Remove Stop
          </Button>
        </div>
      </SheetDialog>
    </div>
  );
}

interface SortableStopCardProps {
  stop: TripStop;
  idx: number;
  total: number;
  isClosed: boolean;
  hasOverlap: boolean;
  tips?: string[];
  loadingTips: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onFetchTips: () => void;
}

function SortableStopCard({
  stop,
  idx,
  total,
  isClosed,
  hasOverlap,
  tips,
  loadingTips,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  onFetchTips,
}: SortableStopCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: stop.id,
    disabled: isClosed,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const roleLabel = idx === 0 ? 'Origin' : idx === total - 1 ? 'Destination' : `Stop ${idx}`;

  return (
    <m.div
      ref={setNodeRef}
      style={style}
      layout
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ layout: PHYSICAL_SPRING, duration: MOTION_DURATION.base, ease: MOTION_EASE.enter }}
    >
      <Card className="transition-shadow hover:shadow-md">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            {!isClosed && (
              <button
                type="button"
                {...attributes}
                {...listeners}
                aria-label={`Drag ${stop.name}`}
                className="mt-1 cursor-grab text-muted-foreground hover:text-foreground touch-none"
              >
                <GripVertical className="h-4 w-4" />
              </button>
            )}

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={idx === 0 ? 'default' : idx === total - 1 ? 'warning' : 'secondary'}>
                  {roleLabel}
                </Badge>
                <h3 className="text-base font-bold truncate">{stop.name}</h3>
                {hasOverlap && (
                  <Badge variant="destructive" className="text-[11px]">
                    <AlertTriangle className="h-3 w-3" /> Time overlap
                  </Badge>
                )}
              </div>

              {(stop.arrival_at || stop.stay_minutes != null) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  {stop.arrival_at && (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(stop.arrival_at).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                  {stop.stay_minutes != null && stop.stay_minutes > 0 && (
                    <span>Stay: {formatDurationMinutes(stop.stay_minutes)}</span>
                  )}
                </div>
              )}

              {stop.notes && (
                <p className="mt-1.5 text-xs text-muted-foreground">{stop.notes}</p>
              )}

              {tips && tips.length > 0 && (
                <div className="mt-2.5 rounded-xl bg-primary/5 border border-primary/20 p-2.5 space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-primary">
                    <Sparkles className="h-3 w-3" /> Stop Tips
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-xs text-foreground/90">
                    {tips.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Button
                size="icon"
                variant="ghost"
                onClick={onFetchTips}
                disabled={loadingTips}
                title="AI Stop Tips"
                aria-label={`Get tips for ${stop.name}`}
              >
                <Sparkles className={`h-4 w-4 text-primary ${loadingTips ? 'animate-pulse' : ''}`} />
              </Button>
              {!isClosed && (
                <>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={onMoveUp}
                    disabled={idx === 0}
                    aria-label={`Move ${stop.name} up`}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={onMoveDown}
                    disabled={idx === total - 1}
                    aria-label={`Move ${stop.name} down`}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={onEdit}
                    aria-label={`Edit ${stop.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  {total > 2 && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={onDelete}
                      aria-label={`Delete ${stop.name}`}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </m.div>
  );
}
