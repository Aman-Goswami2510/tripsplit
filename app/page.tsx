'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'motion/react';
import {
  Compass,
  Plus,
  Users,
  Sparkles,
  Moon,
  Sun,
  ArrowRight,
  MapPin,
  Calendar,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  ensureAnonymousSession,
  getStoredDisplayName,
  setStoredDisplayName,
} from '@/lib/supabase/auth';
import { CURRENCIES, type CurrencyCode } from '@/lib/finance';
import type { Trip } from '@/lib/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SheetDialog } from '@/components/ui/dialog';
import { useTheme, useToast } from '@/components/providers';
import { HeroBackdrop } from '@/components/landing/hero-backdrop';
import { LiveTripCard } from '@/components/landing/live-trip-card';

const BelowFoldSections = dynamic(() => import('@/components/landing/below-fold'), {
  loading: () => <div className="h-40" />,
});

const HEADLINE_WORDS = [
  'Plan',
  'the',
  'route.',
  'Split',
  'fairly',
  'when',
  'friends',
  'join',
  'late',
  'or',
  'leave',
  'early.',
];

export default function LandingPage() {
  const router = useRouter();
  const { dark, toggleTheme } = useTheme();
  const { toast } = useToast();
  const prefersReduced = useReducedMotion();

  const [displayName, setDisplayName] = React.useState('');
  const [joinCode, setJoinCode] = React.useState('');
  const [myTrips, setMyTrips] = React.useState<Trip[]>([]);
  const [loadingTrips, setLoadingTrips] = React.useState(true);
  const [busyAction, setBusyAction] = React.useState<'demo' | 'join' | 'create' | null>(null);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [tripName, setTripName] = React.useState('');
  const [origin, setOrigin] = React.useState('');
  const [destination, setDestination] = React.useState('');
  const [startDate, setStartDate] = React.useState('2026-12-08');
  const [endDate, setEndDate] = React.useState('2026-12-12');
  const [currency, setCurrency] = React.useState<CurrencyCode>('INR');

  React.useEffect(() => {
    queueMicrotask(() => setDisplayName(getStoredDisplayName()));
    const loadExisting = async () => {
      try {
        const supabase = createClient();
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData.session) {
          setLoadingTrips(false);
          return;
        }
        const { data } = await supabase
          .from('trips')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(4);
        if (data) setMyTrips(data as Trip[]);
      } catch {
        // Ignore
      } finally {
        setLoadingTrips(false);
      }
    };
    loadExisting();
  }, []);

  const requireName = () => {
    const clean = displayName.trim();
    if (!clean) {
      toast('Please enter your name first', 'error');
      return null;
    }
    setStoredDisplayName(clean);
    return clean;
  };

  const handleTryDemo = async () => {
    setBusyAction('demo');
    try {
      const name = displayName.trim() || 'Aman';
      setStoredDisplayName(name);
      await ensureAnonymousSession(name);
      const supabase = createClient();
      const { data, error } = await supabase.rpc('create_demo_trip', {
        p_display_name: name,
      });
      if (error) throw error;
      const tripId = (data as { trip: Trip }).trip.id;
      toast('Rajasthan demo trip created!', 'success');
      router.push(`/trip/${tripId}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not create demo trip', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = requireName();
    if (!name) return;
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) {
      toast('Enter a valid trip join code', 'error');
      return;
    }
    setBusyAction('join');
    try {
      await ensureAnonymousSession(name);
      const supabase = createClient();
      const { data, error } = await supabase.rpc('join_trip', {
        p_join_code: code,
        p_display_name: name,
      });
      if (error) throw error;
      const tripId = (data as { trip: Trip }).trip.id;
      toast('Joined trip!', 'success');
      router.push(`/trip/${tripId}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Invalid join code', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = requireName();
    if (!name) return;
    if (!tripName.trim() || !origin.trim() || !destination.trim()) {
      toast('Please fill in trip name, origin, and destination', 'error');
      return;
    }
    if (endDate < startDate) {
      toast('End date cannot be before start date', 'error');
      return;
    }
    setBusyAction('create');
    try {
      await ensureAnonymousSession(name);
      const supabase = createClient();
      const { data, error } = await supabase.rpc('create_trip', {
        p_name: tripName.trim(),
        p_origin: origin.trim(),
        p_destination: destination.trim(),
        p_start_date: startDate,
        p_end_date: endDate,
        p_base_currency: currency,
        p_display_name: name,
      });
      if (error) throw error;
      const tripId = (data as { trip: Trip }).trip.id;
      toast('Trip created!', 'success');
      setCreateOpen(false);
      router.push(`/trip/${tripId}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to create trip', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="min-h-screen bg-background bg-travel-mesh text-foreground flex flex-col relative overflow-x-hidden">
      <HeroBackdrop />

      {/* Top Bar */}
      <header className="border-b border-border/70 bg-card/75 backdrop-blur-md sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-500 text-white shadow-sm">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight">TripSplit</span>
              <span className="ml-2 hidden rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary sm:inline">
                Route + Fair Splits
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="rounded-xl border border-border bg-card/80 p-2 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition-colors"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Two-Column Hero (fits above fold on 390px and 1280px) */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-5 sm:py-8 lg:py-10">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center lg:gap-8">
          {/* Left Column */}
          <div className="lg:col-span-6 space-y-3.5 sm:space-y-4">
            <Badge
              variant="default"
              className="px-3 py-1 text-[11px] border-primary/25 bg-primary/10 text-primary"
            >
              Built for messy group trips
            </Badge>

            <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl lg:text-[42px] leading-[1.12]">
              {HEADLINE_WORDS.map((word, idx) => {
                const isHighlight = word === 'Split' || word === 'fairly';
                return (
                  <motion.span
                    key={`${word}-${idx}`}
                    initial={{ opacity: prefersReduced ? 1 : 0, y: prefersReduced ? 0 : 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: prefersReduced ? 0 : idx * 0.035 }}
                    className={`inline-block mr-[0.26em] ${
                      isHighlight
                        ? 'bg-gradient-to-r from-teal-600 to-orange-500 dark:from-teal-400 dark:to-orange-400 bg-clip-text text-transparent'
                        : ''
                    }`}
                  >
                    {word}
                  </motion.span>
                );
              })}
            </h1>

            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-xl">
              Multi-stop routes with travel modes, integer-exact expense splits, live balances, and a
              minimal-transfer settlement plan.
            </p>

            {/* Compact Name + Primary CTAs + Join Card */}
            <div className="glass-card rounded-2xl p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label
                  htmlFor="display-name"
                  className="text-xs font-bold text-muted-foreground shrink-0 sm:w-20"
                >
                  Your name
                </label>
                <Input
                  id="display-name"
                  placeholder="e.g. Aman"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={60}
                  className="h-9"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  size="default"
                  onClick={() => setCreateOpen(true)}
                  className="h-10 rounded-xl"
                >
                  <Plus className="h-4 w-4" />
                  Create a trip
                </Button>

                <button
                  type="button"
                  onClick={handleTryDemo}
                  disabled={busyAction !== null}
                  className="relative overflow-hidden inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 via-teal-500 to-orange-500 px-4 text-sm font-bold text-white shadow-md transition-transform active:scale-[0.98] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent shimmer-sweep"
                  />
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {busyAction === 'demo' ? 'Loading...' : 'Try demo trip'}
                  </span>
                </button>
              </div>

              <form onSubmit={handleJoin} className="flex gap-2 pt-1 border-t border-border/60">
                <div className="relative flex-1">
                  <Users className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    aria-label="Trip join code"
                    placeholder="Join with code (e.g. K7M2P9)"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    maxLength={8}
                    className="h-9 pl-9 font-mono uppercase tracking-wider text-xs"
                  />
                </div>
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="h-9 px-3.5"
                  disabled={busyAction !== null}
                >
                  {busyAction === 'join' ? '...' : 'Join'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </form>
            </div>

            {/* Recent Trips (compact) */}
            {!loadingTrips && myTrips.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Recent Trips
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {myTrips.slice(0, 2).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => router.push(`/trip/${t.id}`)}
                      className="glass-card flex items-center justify-between rounded-xl px-3 py-2 text-left transition-transform hover:-translate-y-0.5 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold truncate">{t.name}</span>
                          <Badge
                            variant={t.status === 'active' ? 'success' : 'secondary'}
                            className="text-[10px] px-1.5 py-0"
                          >
                            {t.status}
                          </Badge>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground truncate">
                          <span className="flex items-center gap-0.5 truncate">
                            <MapPin className="h-2.5 w-2.5" /> {t.origin}→{t.destination}
                          </span>
                          <span className="flex items-center gap-0.5 shrink-0">
                            <Calendar className="h-2.5 w-2.5" /> {t.start_date}
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0 ml-1" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Animated Live Trip Card */}
          <div className="lg:col-span-6">
            <LiveTripCard />
          </div>
        </div>
      </main>

      <BelowFoldSections />

      {/* Create Trip Dialog */}
      <SheetDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create a new trip"
        description="Set your route endpoints, dates, and base currency."
      >
        <form onSubmit={handleCreateTrip} className="space-y-4">
          {!displayName.trim() && (
            <div className="space-y-1.5">
              <label htmlFor="modal-name" className="text-xs font-semibold">
                Your Display Name
              </label>
              <Input
                id="modal-name"
                placeholder="e.g. Aman"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
          )}
          <div className="space-y-1.5">
            <label htmlFor="trip-name" className="text-xs font-semibold">
              Trip Name
            </label>
            <Input
              id="trip-name"
              placeholder="e.g. Goa New Year"
              value={tripName}
              onChange={(e) => setTripName(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="trip-origin" className="text-xs font-semibold">
                Origin
              </label>
              <Input
                id="trip-origin"
                placeholder="Mumbai"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="trip-dest" className="text-xs font-semibold">
                Destination
              </label>
              <Input
                id="trip-dest"
                placeholder="Goa"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="trip-start" className="text-xs font-semibold">
                Start Date
              </label>
              <Input
                id="trip-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="trip-end" className="text-xs font-semibold">
                End Date
              </label>
              <Input
                id="trip-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="trip-currency" className="text-xs font-semibold">
              Base Currency
            </label>
            <select
              id="trip-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="flex h-10 w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {Object.values(CURRENCIES).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol}) — {c.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" className="w-full" size="lg" disabled={busyAction === 'create'}>
            {busyAction === 'create' ? 'Creating...' : 'Create Trip'}
          </Button>
        </form>
      </SheetDialog>
    </div>
  );
}
