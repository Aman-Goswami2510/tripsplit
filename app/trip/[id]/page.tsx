'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AnimatePresence, m } from 'motion/react';
import {
  Map,
  Receipt,
  Scale,
  Users,
  BarChart3,
  Compass,
  Moon,
  Sun,
  UserPlus,
  RefreshCw,
  WifiOff,
  ArrowLeft,
  Calendar,
  Keyboard,
} from 'lucide-react';
import { MOTION_DURATION, MOTION_EASE, PHYSICAL_SPRING } from '@/lib/motion';
import { SheetDialog } from '@/components/ui/dialog';
import { createClient } from '@/lib/supabase/client';
import { ensureAnonymousSession } from '@/lib/supabase/auth';
import type {
  ActivityLogRow,
  SettlementRow,
  Trip,
  TripExpense,
  TripMember,
  TripStop,
} from '@/lib/supabase/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useTheme } from '@/components/providers';
import { InviteModal } from '@/components/trip/invite-modal';
import { RouteTab } from '@/components/trip/route-tab';
import { ExpensesTab } from '@/components/trip/expenses-tab';
import { BalancesTab } from '@/components/trip/balances-tab';
import { MembersTab } from '@/components/trip/members-tab';
import { SummaryTab } from '@/components/trip/summary-tab';

type TabKey = 'route' | 'expenses' | 'balances' | 'members' | 'summary';

const NAV_ITEMS: {
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { key: 'route', label: 'Route', icon: Map },
  { key: 'expenses', label: 'Expenses', icon: Receipt },
  { key: 'balances', label: 'Balances', icon: Scale },
  { key: 'members', label: 'Members', icon: Users },
  { key: 'summary', label: 'Summary', icon: BarChart3 },
];

interface CachedSnapshot {
  trip: Trip;
  members: TripMember[];
  stops: TripStop[];
  expenses: TripExpense[];
  settlements: SettlementRow[];
  activities: ActivityLogRow[];
}

export default function TripWorkspacePage() {
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-background" />}>
      <TripWorkspaceInner />
    </React.Suspense>
  );
}

function TripWorkspaceInner() {
  const params = useParams<{ id: string }>();
  const tripId = params?.id ?? '';
  const { dark, toggleTheme } = useTheme();

  const [tab, setTab] = React.useState<TabKey>('route');
  const [userId, setUserId] = React.useState<string | null>(null);
  const [trip, setTrip] = React.useState<Trip | null>(null);
  const [members, setMembers] = React.useState<TripMember[]>([]);
  const [stops, setStops] = React.useState<TripStop[]>([]);
  const [expenses, setExpenses] = React.useState<TripExpense[]>([]);
  const [settlements, setSettlements] = React.useState<SettlementRow[]>([]);
  const [activities, setActivities] = React.useState<ActivityLogRow[]>([]);

  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [realtimeLive, setRealtimeLive] = React.useState(false);
  const realtimeLiveRef = React.useRef(false);
  const [conflictBanner, setConflictBanner] = React.useState(false);
  const [offlineBanner, setOfflineBanner] = React.useState(false);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const [openNewSignal, setOpenNewSignal] = React.useState(0);
  const [focusSearchSignal, setFocusSearchSignal] = React.useState(0);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (inInput) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setTab('expenses');
        setOpenNewSignal((c) => c + 1);
      } else if (e.key === '/') {
        e.preventDefault();
        setTab('expenses');
        setFocusSearchSignal((c) => c + 1);
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadAll = React.useCallback(
    async (clearConflict = false) => {
      if (!tripId) return;
      try {
        const uid = await ensureAnonymousSession();
        setUserId(uid);
        const supabase = createClient();

        const [tripRes, memRes, stopRes, expRes, setRes, actRes] = await Promise.all([
          supabase.from('trips').select('*').eq('id', tripId).single(),
          supabase
            .from('members')
            .select('*')
            .eq('trip_id', tripId)
            .order('joined_at', { ascending: true }),
          supabase
            .from('stops')
            .select('*')
            .eq('trip_id', tripId)
            .order('position', { ascending: true }),
          supabase
            .from('expenses')
            .select('*, expense_participants(*)')
            .eq('trip_id', tripId)
            .order('expense_at', { ascending: false }),
          supabase.from('settlements').select('*').eq('trip_id', tripId),
          supabase
            .from('activity_log')
            .select('*')
            .eq('trip_id', tripId)
            .order('created_at', { ascending: false })
            .limit(40),
        ]);

        if (tripRes.error || !tripRes.data) {
          throw new Error(tripRes.error?.message ?? 'Trip not found or access denied');
        }

        const snapshot: CachedSnapshot = {
          trip: tripRes.data as Trip,
          members: (memRes.data ?? []) as TripMember[],
          stops: (stopRes.data ?? []) as TripStop[],
          expenses: (expRes.data ?? []) as TripExpense[],
          settlements: (setRes.data ?? []) as SettlementRow[],
          activities: (actRes.data ?? []) as ActivityLogRow[],
        };

        setTrip(snapshot.trip);
        setMembers(snapshot.members);
        setStops(snapshot.stops);
        setExpenses(snapshot.expenses);
        setSettlements(snapshot.settlements);
        setActivities(snapshot.activities);
        setErrorMsg(null);
        setOfflineBanner(false);
        if (clearConflict) setConflictBanner(false);

        try {
          localStorage.setItem(`tripsplit_cache_${tripId}`, JSON.stringify(snapshot));
        } catch {
          // Ignore storage quota errors
        }
      } catch (err) {
        // Offline read fallback from last-loaded trip cache
        try {
          const raw = localStorage.getItem(`tripsplit_cache_${tripId}`);
          if (raw) {
            const cached = JSON.parse(raw) as CachedSnapshot;
            setTrip(cached.trip);
            setMembers(cached.members);
            setStops(cached.stops);
            setExpenses(cached.expenses);
            setSettlements(cached.settlements);
            setActivities(cached.activities);
            setOfflineBanner(true);
            setLoading(false);
            return;
          }
        } catch {
          // Ignore cache error
        }
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load trip');
      } finally {
        setLoading(false);
      }
    },
    [tripId]
  );

  React.useEffect(() => {
    void (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  // Realtime subscription + 10s polling fallback
  React.useEffect(() => {
    if (!tripId) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`trip-${tripId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` },
        () => loadAll()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'members', filter: `trip_id=eq.${tripId}` },
        () => loadAll()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stops', filter: `trip_id=eq.${tripId}` },
        () => loadAll()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expenses', filter: `trip_id=eq.${tripId}` },
        () => loadAll()
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expense_participants' }, () =>
        loadAll()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'settlements', filter: `trip_id=eq.${tripId}` },
        () => loadAll()
      )
      .subscribe((status: string) => {
        const isLive = status === 'SUBSCRIBED';
        realtimeLiveRef.current = isLive;
        setRealtimeLive(isLive);
      });

    const pollInterval = setInterval(() => {
      if (!realtimeLiveRef.current) {
        void loadAll();
      }
    }, 10_000);

    return () => {
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
    };
  }, [tripId, loadAll]);

  const currentMember = React.useMemo(
    () => members.find((m) => m.user_id === userId) ?? null,
    [members, userId]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-background p-4 sm:p-8 max-w-4xl mx-auto space-y-5">
        <div className="h-20 w-full rounded-2xl skeleton-shimmer" />
        <div className="h-56 w-full rounded-2xl skeleton-shimmer" />
        <div className="space-y-3">
          <div className="h-24 w-full rounded-2xl skeleton-shimmer" />
          <div className="h-24 w-full rounded-2xl skeleton-shimmer" />
        </div>
      </div>
    );
  }

  if (errorMsg || !trip) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 text-center space-y-4">
        <h1 className="text-xl font-bold">Could not load trip</h1>
        <p className="text-sm text-muted-foreground max-w-md">{errorMsg}</p>
        <Link href="/">
          <Button>
            <ArrowLeft className="h-4 w-4" /> Back to Home
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-border md:bg-card md:sticky md:top-0 md:h-screen no-print">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-extrabold text-base">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Compass className="h-4 w-4" />
            </div>
            TripSplit
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted cursor-pointer"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <div className="p-4 border-b border-border space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-bold text-sm truncate">{trip.name}</h1>
            <Badge variant={trip.status === 'active' ? 'success' : 'secondary'}>
              {trip.status}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground truncate">
            {trip.origin} → {trip.destination}
          </p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {active && (
                  <m.span
                    layoutId="desktop-tab-pill"
                    transition={PHYSICAL_SPRING}
                    className="absolute inset-0 rounded-xl bg-primary -z-10"
                  />
                )}
                <Icon className="h-4 w-4" strokeWidth={1.75} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-border space-y-2">
          <Button className="w-full" size="sm" onClick={() => setInviteOpen(true)}>
            <UserPlus className="h-4 w-4" strokeWidth={1.75} /> Invite ({trip.join_code})
          </Button>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
            <span className="flex items-center gap-1.5">
              {realtimeLive ? (
                <>
                  <m.span
                    animate={{ opacity: [0.5, 1, 0.5] }}
                    transition={{ duration: 2.4, repeat: Infinity }}
                    className="inline-block h-2 w-2 rounded-full bg-emerald-600"
                  />
                  Live sync
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 text-amber-600" strokeWidth={1.75} /> 10s poll
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
              title="Keyboard shortcuts (?)"
            >
              <Keyboard className="h-3 w-3" strokeWidth={1.75} /> ?
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-8">
        {/* Mobile Header */}
        <header className="md:hidden glass sticky top-0 z-30 border-x-0 border-t-0 rounded-none px-4 py-3 flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              aria-label="Home"
              className="text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="font-bold text-sm truncate">{trip.name}</h1>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className={realtimeLive ? 'text-emerald-600' : 'text-amber-600'}>
                  {realtimeLive ? '● Live' : '○ Reconnecting'}
                </span>
                <span>· {trip.base_currency}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button size="sm" variant="outline" onClick={() => setInviteOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" /> {trip.join_code}
            </Button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted cursor-pointer"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Offline Snapshot Banner */}
        {offlineBanner && (
          <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-medium text-muted-foreground">
            <span>You&apos;re offline — showing your last synced trip snapshot.</span>
            <Button size="sm" variant="outline" onClick={() => void loadAll(false)}>
              Retry
            </Button>
          </div>
        )}

        {/* Optimistic Lock Conflict Banner */}
        {conflictBanner && (
          <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-800 dark:text-amber-200">
            <span>Someone just changed this item while you were editing.</span>
            <Button size="sm" variant="outline" onClick={() => void loadAll(true)}>
              <RefreshCw className="h-3.5 w-3.5" /> Reload latest
            </Button>
          </div>
        )}

        <main className="mx-auto w-full max-w-4xl p-4 sm:p-6 space-y-5">
          {/* Glass Trip Header with Dates & Stacked Animated Avatars */}
          <div className="glass rounded-[20px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
                  {trip.name}
                </h2>
                <Badge variant={trip.status === 'active' ? 'success' : 'secondary'}>
                  {trip.status}
                </Badge>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground/80">
                  {trip.origin} → {trip.destination}
                </span>
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  {trip.start_date} – {trip.end_date}
                </span>
              </div>
            </div>

            <div className="flex items-center -space-x-2">
              {members.slice(0, 6).map((member, idx) => {
                const colors = [
                  'bg-teal-600',
                  'bg-orange-500',
                  'bg-blue-600',
                  'bg-slate-600',
                  'bg-emerald-600',
                  'bg-rose-600',
                ];
                return (
                  <m.div
                    key={member.id}
                    initial={{ opacity: 0, scale: 0.75 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: idx * 0.04, duration: MOTION_DURATION.fast }}
                    title={member.display_name}
                    className={`flex h-8 w-8 items-center justify-center rounded-full ${
                      colors[idx % colors.length]
                    } text-xs font-bold text-white ring-2 ring-background shadow-xs`}
                  >
                    {member.display_name.slice(0, 1).toUpperCase()}
                  </m.div>
                );
              })}
              {members.length > 6 && (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-[11px] font-bold ring-2 ring-background">
                  +{members.length - 6}
                </div>
              )}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <m.div
              key={tab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE.enter }}
            >
              {tab === 'route' && (
                <RouteTab
                  trip={trip}
                  stops={stops}
                  onRefresh={loadAll}
                  onConflict={() => setConflictBanner(true)}
                />
              )}
              {tab === 'expenses' && (
                <ExpensesTab
                  trip={trip}
                  members={members}
                  stops={stops}
                  expenses={expenses}
                  currentMember={currentMember}
                  currentUserId={userId}
                  onRefresh={loadAll}
                  onConflict={() => setConflictBanner(true)}
                  openNewSignal={openNewSignal}
                  focusSearchSignal={focusSearchSignal}
                />
              )}
              {tab === 'balances' && (
                <BalancesTab trip={trip} members={members} expenses={expenses} />
              )}
              {tab === 'members' && (
                <MembersTab
                  trip={trip}
                  members={members}
                  activities={activities}
                  currentMember={currentMember}
                  onRefresh={loadAll}
                  onOpenInvite={() => setInviteOpen(true)}
                />
              )}
              {tab === 'summary' && (
                <SummaryTab
                  trip={trip}
                  members={members}
                  expenses={expenses}
                  settlementRows={settlements}
                  currentMember={currentMember}
                  onRefresh={loadAll}
                />
              )}
            </m.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Trip navigation"
        className="md:hidden glass fixed bottom-0 left-0 right-0 z-30 border-x-0 border-b-0 rounded-none grid grid-cols-5 px-1 pt-1 pb-safe no-print"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`relative flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                active ? 'text-primary' : 'text-muted-foreground'
              }`}
            >
              {active && (
                <m.span
                  layoutId="mobile-tab-pill"
                  transition={PHYSICAL_SPRING}
                  className="absolute inset-0 rounded-xl bg-primary/12 -z-10"
                />
              )}
              <Icon className="h-4 w-4 mb-0.5" strokeWidth={1.75} />
              {item.label}
            </button>
          );
        })}
      </nav>

      <InviteModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        trip={trip}
        isAdmin={currentMember?.role === 'admin'}
        onUpdated={loadAll}
      />

      <SheetDialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Keyboard Shortcuts"
        description="Navigate faster on desktop."
      >
        <div className="space-y-2.5 text-sm">
          {[
            { key: 'N', desc: 'Add a new expense' },
            { key: '/', desc: 'Search expenses' },
            { key: '?', desc: 'Toggle this shortcuts help' },
            { key: 'Esc', desc: 'Close open dialog' },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between rounded-xl border border-border px-3 py-2"
            >
              <span className="text-muted-foreground">{item.desc}</span>
              <kbd className="rounded-lg border border-border bg-muted px-2 py-0.5 text-xs font-bold">
                {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </SheetDialog>
    </div>
  );
}
