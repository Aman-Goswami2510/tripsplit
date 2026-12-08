'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { m, useReducedMotion } from 'motion/react';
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
import { MOTION_DURATION, MOTION_EASE } from '@/lib/motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SheetDialog } from '@/components/ui/dialog';
import { useTheme, useToast } from '@/components/providers';
import { StoryClockProvider } from '@/components/landing/story-clock';
import { HeroBackdrop } from '@/components/landing/hero-backdrop';
import { LiveTripCard } from '@/components/landing/live-trip-card';

const BelowFoldSections = dynamic(() => import('@/components/landing/below-fold'), {
  loading: () => <div className="h-40" />,
});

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
  const [nameError, setNameError] = React.useState<string | null>(null);

  const nameInputRef = React.useRef<HTMLInputElement>(null);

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
      setNameError('Enter your name so friends know who paid.');
      nameInputRef.current?.focus();
      toast('Enter your name first', 'error');
      return null;
    }
    setNameError(null);
    setStoredDisplayName(clean);
    return clean;
  };

  const handleTryDemo = async () => {
    setBusyAction('demo');
    try {
      const name = displayName.trim() || 'Guest';
      setStoredDisplayName(name);
      await ensureAnonymousSession(name);
      const supabase = createClient();
      const { data, error } = await supabase.rpc('create_demo_trip', {
        p_display_name: name,
      });
      if (error) throw error;
      const tripId = (data as { trip: Trip }).trip.id;
      toast('Rajasthan demo trip ready', 'success');
      router.push(`/trip/${tripId}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Couldn’t open demo trip. Try again.', 'error');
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
      toast('Enter the 6-character trip code', 'error');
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
      toast('Joined trip', 'success');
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
      toast('Fill in trip name, origin, and destination', 'error');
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
      toast('Trip created', 'success');
      setCreateOpen(false);
      router.push(`/trip/${tripId}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Couldn’t create trip. Try again.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <StoryClockProvider>
      <div className="min-h-screen bg-background text-foreground flex flex-col relative overflow-x-hidden">
        <HeroBackdrop />

        {/* Glass Sticky Header */}
        <header className="glass sticky top-0 z-30 border-x-0 border-t-0 rounded-none">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Compass className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <span className="text-base font-bold tracking-[-0.02em]">TripSplit</span>
            </div>
            <div className="flex items-center gap-2">
              <a
                href="https://github.com/Aman-Goswami2510/tripsplit"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="TripSplit on GitHub"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-border bg-card/80 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
                </svg>
              </a>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle dark mode"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-border bg-card/80 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition-colors"
              >
                {dark ? (
                  <Sun className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Moon className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Two-Column Hero (left-aligned grid) */}
        <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-5 sm:py-8 lg:py-10">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center lg:gap-10">
            {/* Left Column */}
            <div className="lg:col-span-6 space-y-4">
              <span className="inline-block rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-primary">
                Group Trip Planner
              </span>

              <m.h1
                initial={{ opacity: prefersReduced ? 1 : 0, y: prefersReduced ? 0 : 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: MOTION_DURATION.base, ease: MOTION_EASE.enter }}
                className="text-[26px] font-bold tracking-[-0.02em] sm:text-4xl lg:text-[42px] leading-[1.12]"
              >
                Plan the route.{' '}
                <span className="bg-gradient-to-r from-teal-700 to-teal-500 dark:from-teal-300 dark:to-teal-500 bg-clip-text text-transparent">
                  Split fairly
                </span>{' '}
                when friends join late or leave early.
              </m.h1>

              <p className="text-sm sm:text-base text-muted-foreground leading-[1.6] max-w-lg">
                Multi-stop routes with travel modes, integer-exact expense splits, live balances,
                and a minimal-transfer settlement plan.
              </p>

              {/* Glass Create / Join Form Card */}
              <div className="glass rounded-2xl p-4 space-y-3">
                <div className="space-y-1">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <label
                      htmlFor="display-name"
                      className="text-xs font-semibold text-foreground shrink-0 sm:w-20"
                    >
                      Your name
                    </label>
                    <Input
                      ref={nameInputRef}
                      id="display-name"
                      autoComplete="name"
                      placeholder="e.g. Aman"
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        if (nameError) setNameError(null);
                      }}
                      maxLength={60}
                      className="h-10"
                    />
                  </div>
                  {nameError && (
                    <p className="text-xs font-medium text-destructive sm:pl-22">{nameError}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <Button onClick={() => setCreateOpen(true)} className="min-h-[44px]">
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    Create a trip
                  </Button>

                  <Button
                    variant="outline"
                    onClick={handleTryDemo}
                    disabled={busyAction !== null}
                    className="min-h-[44px] border-primary/35 hover:border-primary"
                  >
                    <Sparkles className="h-4 w-4 text-primary shrink-0" strokeWidth={1.75} />
                    <span className="truncate">
                      {busyAction === 'demo' ? 'Loading…' : 'Try demo trip'}
                    </span>
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  No sign-up needed · Instant copy of the Rajasthan Trip
                </p>

                <form onSubmit={handleJoin} className="flex gap-2 pt-2 border-t border-border/70">
                  <div className="relative flex-1">
                    <Users
                      className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"
                      strokeWidth={1.75}
                    />
                    <Input
                      aria-label="Trip join code"
                      enterKeyHint="go"
                      placeholder="Join with code (e.g. K7M2P9)"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      maxLength={8}
                      className="h-10 pl-9 uppercase tracking-wider text-xs"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    className="min-h-[40px] px-3.5"
                    disabled={busyAction !== null}
                  >
                    {busyAction === 'join' ? '…' : 'Join'}
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </Button>
                </form>
              </div>

              {/* Recent Trips (solid cards) */}
              {!loadingTrips && myTrips.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">Recent trips</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {myTrips.slice(0, 2).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => router.push(`/trip/${t.id}`)}
                        className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 text-left elev-raised transition-colors hover:border-primary/40 cursor-pointer"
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
                              <MapPin className="h-2.5 w-2.5" strokeWidth={1.75} /> {t.origin} →{' '}
                              {t.destination}
                            </span>
                            <span className="flex items-center gap-0.5 shrink-0">
                              <Calendar className="h-2.5 w-2.5" strokeWidth={1.75} /> {t.start_date}
                            </span>
                          </div>
                        </div>
                        <ArrowRight
                          className="h-3.5 w-3.5 text-muted-foreground shrink-0 ml-1"
                          strokeWidth={1.75}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Hero Live Trip Card */}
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
                  autoComplete="name"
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
                className="flex h-10 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" className="w-full" size="lg" disabled={busyAction === 'create'}>
              {busyAction === 'create' ? 'Creating…' : 'Create Trip'}
            </Button>
          </form>
        </SheetDialog>
      </div>
    </StoryClockProvider>
  );
}
