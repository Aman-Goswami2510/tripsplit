'use client';

import * as React from 'react';
import { AnimatePresence, m } from 'motion/react';
import { Train, Car, Bus, CheckCircle2, MessageSquare } from 'lucide-react';
import {
  splitEqual,
  computeBalances,
  simplifyDebts,
  formatMoney,
  type FinanceMember,
  type FinanceExpense,
} from '@/lib/finance';
import { MOTION_DURATION, MOTION_EASE } from '@/lib/motion';
import { useStoryClock } from './story-clock';

const DEMO_MEMBERS: FinanceMember[] = [
  {
    id: 'aman',
    display_name: 'Aman',
    role: 'admin',
    joined_at: '2026-12-01T08:00:00+05:30',
    left_at: null,
  },
  {
    id: 'riya',
    display_name: 'Riya',
    role: 'member',
    joined_at: '2026-12-01T08:00:00+05:30',
    left_at: null,
  },
  {
    id: 'karan',
    display_name: 'Karan',
    role: 'member',
    joined_at: '2026-12-01T08:00:00+05:30',
    left_at: null,
  },
  {
    id: 'neha',
    display_name: 'Neha',
    role: 'member',
    joined_at: '2026-12-04T09:00:00+05:30',
    left_at: null,
  },
];

function formatWithThinSpaceAndMinus(minor: number): string {
  const absFormatted = formatMoney(Math.abs(minor), 'INR').replace('₹', '₹\u2009');
  if (minor > 0) return `+${absFormatted}`;
  if (minor < 0) return `−${absFormatted}`; // U+2212 minus sign
  return absFormatted;
}

export function LiveTripCard() {
  const { beatTime: t, prefersReduced } = useStoryClock();

  const showAjmer = t >= 6.0 || prefersReduced;
  const showNeha = t >= 8.0 || prefersReduced;
  const includeDinner = t >= 4.0 || prefersReduced;
  const includeScooter = t >= 10.0 || prefersReduced;
  const showSettledFooter = t >= 12.5 || prefersReduced;

  // Compute real balances via /lib/finance (zero hard-coded math)
  const { balances, transfers } = React.useMemo(() => {
    const activeMembers = showNeha ? DEMO_MEMBERS : DEMO_MEMBERS.slice(0, 3);
    const hotelShares = splitEqual(900000, ['aman', 'riya', 'karan']);
    const expenses: FinanceExpense[] = [
      {
        id: 'hotel',
        title: 'Jaipur Hotel',
        amount_minor: 900000,
        category: 'stay',
        expense_at: '2026-12-01T14:00:00+05:30',
        paid_by: 'aman',
        split_type: 'equal',
        is_fixed: true,
        status: 'confirmed',
        participants: Object.entries(hotelShares).map(([member_id, share_minor]) => ({
          member_id,
          share_minor,
          explicit_override: false,
        })),
      },
    ];

    if (includeDinner) {
      const dinnerShares = splitEqual(240000, ['aman', 'riya', 'karan']);
      expenses.push({
        id: 'dinner',
        title: 'Dinner',
        amount_minor: 240000,
        category: 'food',
        expense_at: '2026-12-02T20:00:00+05:30',
        paid_by: 'riya',
        split_type: 'equal',
        is_fixed: false,
        status: 'confirmed',
        participants: Object.entries(dinnerShares).map(([member_id, share_minor]) => ({
          member_id,
          share_minor,
          explicit_override: false,
        })),
      });
    }

    if (includeScooter) {
      const scooterShares = splitEqual(120000, ['aman', 'riya', 'karan', 'neha']);
      expenses.push({
        id: 'scooter',
        title: 'Scooter',
        amount_minor: 120000,
        category: 'transport',
        expense_at: '2026-12-04T14:00:00+05:30',
        paid_by: 'karan',
        split_type: 'equal',
        is_fixed: false,
        status: 'confirmed',
        participants: Object.entries(scooterShares).map(([member_id, share_minor]) => ({
          member_id,
          share_minor,
          explicit_override: false,
        })),
      });
    }

    const bals = computeBalances(activeMembers, expenses);
    const xfers = simplifyDebts(bals);
    return { balances: bals, transfers: xfers };
  }, [showNeha, includeDinner, includeScooter]);

  // Stop-dot state: past (filled teal), current (ring), upcoming (hollow)
  const currentStopIdx = t < 3.5 ? 1 : t < 6.0 ? 2 : t < 9.5 ? 3 : 4;

  const stops = React.useMemo(() => {
    const base = [
      { id: 'delhi', name: 'Delhi', mode: null as string | null, tag: 'Day 1' },
      { id: 'jaipur', name: 'Jaipur', mode: 'Train', tag: 'Day 1–2' },
      { id: 'pushkar', name: 'Pushkar', mode: 'Cab', tag: 'Day 3–4' },
      { id: 'udaipur', name: 'Udaipur', mode: 'Bus', tag: 'Day 5–6' },
    ];
    if (!showAjmer) return base;
    return [
      base[0],
      base[1],
      { id: 'ajmer', name: 'Ajmer', mode: 'Cab', tag: 'Added Day 3' },
      base[2],
      base[3],
    ];
  }, [showAjmer]);

  const storyCaption =
    t < 4.0
      ? 'Aman paid ₹\u20099,000 · Hotel'
      : t < 6.0
        ? 'Riya: Dinner was ₹\u20092,400'
        : t < 8.0
          ? 'Added Ajmer between Jaipur & Pushkar'
          : t < 10.0
            ? 'Neha joined Day 4 (hotel & dinner excluded)'
            : 'Karan paid ₹\u20091,200 · Scooter';

  return (
    <m.div
      initial={{ opacity: prefersReduced ? 1 : 0, y: prefersReduced ? 0 : 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: MOTION_DURATION.slow, ease: MOTION_EASE.enter }}
      className="glass rounded-3xl p-5 sm:p-6 space-y-4 relative overflow-hidden"
    >
      {/* Top header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-primary" />
            <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-primary">
              Live Trip Preview
            </span>
          </div>
          <h2 className="text-base font-bold tracking-[-0.01em] mt-0.5">Rajasthan Trip · 6 Days</h2>
        </div>

        <AnimatePresence>
          {showNeha && (
            <m.span
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: MOTION_DURATION.base, ease: MOTION_EASE.enter }}
              className="rounded-lg border border-accent/25 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent"
            >
              Neha joined Day 4
            </m.span>
          )}
        </AnimatePresence>
      </div>

      {/* Route Timeline */}
      <div className="rounded-2xl border border-border bg-card/90 p-3.5 space-y-1">
        <AnimatePresence initial={false}>
          {stops.map((s, idx) => {
            const isPast = idx < currentStopIdx;
            const isCurrent = idx === currentStopIdx;
            return (
              <m.div
                key={s.id}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: MOTION_DURATION.base, ease: MOTION_EASE.enter }}
                className="flex items-center justify-between text-xs py-1 overflow-hidden"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-full transition-colors ${
                      isPast
                        ? 'bg-primary'
                        : isCurrent
                          ? 'bg-card border-2 border-primary ring-2 ring-primary/20'
                          : 'bg-transparent border-2 border-slate-300 dark:border-slate-600'
                    }`}
                  />
                  <span className="font-semibold">{s.name}</span>
                  {s.mode && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {s.mode === 'Train' && (
                        <Train className="h-3 w-3 text-primary" strokeWidth={1.75} />
                      )}
                      {s.mode === 'Cab' && (
                        <Car className="h-3 w-3 text-primary" strokeWidth={1.75} />
                      )}
                      {s.mode === 'Bus' && (
                        <Bus className="h-3 w-3 text-primary" strokeWidth={1.75} />
                      )}
                      {s.mode}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-muted-foreground">{s.tag}</span>
              </m.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Live Balances */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="text-[12px] font-semibold uppercase tracking-[0.06em]">Balances</span>
          <span className="inline-flex items-center gap-1 text-[11px] truncate">
            <MessageSquare className="h-3 w-3 text-primary shrink-0" strokeWidth={1.75} />
            <span className="truncate">{storyCaption}</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {balances.map((b) => (
            <div
              key={b.member_id}
              className="flex items-center justify-between rounded-xl border border-border bg-card/90 px-3 py-2 text-xs"
            >
              <span className="font-semibold">{b.display_name}</span>
              <span
                className={`money-tabular rounded-lg px-2 py-0.5 font-bold ${
                  b.net_minor > 0
                    ? 'money-pos'
                    : b.net_minor < 0
                      ? 'money-neg'
                      : 'text-muted-foreground bg-muted'
                }`}
              >
                {formatWithThinSpaceAndMinus(b.net_minor)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Settlement Footer */}
      <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/8 px-3.5 py-2.5 text-xs font-semibold text-primary">
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
          {showSettledFooter
            ? `${transfers.length} payments settle everyone`
            : `${transfers.length} transfers pending`}
        </span>
        <span className="money-tabular text-[11px] text-muted-foreground">Exact minor units</span>
      </div>
    </m.div>
  );
}
