'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SheetDialog } from '@/components/ui/dialog';
import { useTheme, useToast } from '@/components/providers';

export default function LandingPage() {
  const router = useRouter();
  const { dark, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [displayName, setDisplayName] = React.useState('');
  const [joinCode, setJoinCode] = React.useState('');
  const [myTrips, setMyTrips] = React.useState<Trip[]>([]);
  const [loadingTrips, setLoadingTrips] = React.useState(true);
  const [busyAction, setBusyAction] = React.useState<'demo' | 'join' | 'create' | null>(null);

  // Create trip dialog state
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
          .limit(6);
        if (data) setMyTrips(data as Trip[]);
      } catch {
        // Ignore if env not ready
      } finally {
        setLoadingTrips(false);
      }
    };
    loadExisting();
  }, []);

  const requireName = () => {
    const clean = displayName.trim();
    if (!clean) {
      toast('Please enter your display name first', 'error');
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
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-border bg-card/80 backdrop-blur-md sticky top-0 z-30">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight">TripSplit</span>
              <span className="ml-2 hidden rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary sm:inline">
                Route + Fair Splits
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="rounded-xl border border-border bg-card p-2 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main One-Screen Hero */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-8 sm:py-12">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left Pitch */}
          <div className="lg:col-span-6 space-y-5">
            <Badge variant="default" className="px-3 py-1 text-xs">
              Built for messy group trips
            </Badge>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl leading-[1.12]">
              Plan the route.{' '}
              <span className="text-primary">Split fairly</span> when friends join late or leave early.
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Multi-stop timelines with travel modes, instant expense splitting in integer minor units,
              live balances, and an exact minimum-transfer settlement plan.
            </p>

            {/* Quick Identity */}
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-2">
              <label htmlFor="display-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Your Name (for this trip)
              </label>
              <Input
                id="display-name"
                placeholder="e.g. Aman"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                size="lg"
                onClick={() => setCreateOpen(true)}
                className="flex-1 sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                Create a trip
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={handleTryDemo}
                disabled={busyAction !== null}
                className="flex-1 sm:flex-none border-primary/40 text-primary hover:bg-primary/10"
              >
                <Sparkles className="h-4 w-4" />
                {busyAction === 'demo' ? 'Creating demo...' : 'Try demo trip'}
              </Button>
            </div>
          </div>

          {/* Right Action Card: Join + Recent Trips */}
          <div className="lg:col-span-6 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  Join an existing trip
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleJoin} className="flex gap-2">
                  <Input
                    aria-label="Trip join code"
                    placeholder="Enter 6-char code (e.g. K7M2P9)"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    maxLength={8}
                    className="font-mono uppercase tracking-widest"
                  />
                  <Button type="submit" disabled={busyAction !== null}>
                    {busyAction === 'join' ? 'Joining...' : 'Join'}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Recent trips if any */}
            {!loadingTrips && myTrips.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">
                    Your Recent Trips
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {myTrips.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => router.push(`/trip/${t.id}`)}
                      className="flex w-full items-center justify-between rounded-xl border border-border p-3 text-left transition-colors hover:bg-muted cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold truncate">{t.name}</span>
                          <Badge variant={t.status === 'active' ? 'success' : 'secondary'}>
                            {t.status}
                          </Badge>
                        </div>
                        <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {t.origin} → {t.destination}
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" /> {t.start_date}
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </button>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>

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
