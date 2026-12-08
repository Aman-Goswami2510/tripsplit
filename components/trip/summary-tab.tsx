'use client';

import * as React from 'react';
import { m } from 'motion/react';
import { MOTION_DURATION, MOTION_EASE, staggerDelay } from '@/lib/motion';
import { ConfettiBurst } from './confetti';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  Lock,
  Unlock,
  CheckCircle2,
  Circle,
  Download,
  Printer,
  Share2,
  Smartphone,
} from 'lucide-react';
import { buildAnalysis, CURRENCIES, formatMoney, type FinanceExpense } from '@/lib/finance';
import type { SettlementRow, Trip, TripExpense, TripMember } from '@/lib/supabase/types';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { SheetDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/providers';

// Colour-blind-safe Okabe-Ito-inspired palette anchored to teal
const PIE_COLORS = ['#0d9488', '#0284c7', '#d97706', '#b4412f', '#334155', '#64748b'];

interface SummaryTabProps {
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
  settlementRows: SettlementRow[];
  currentMember: TripMember | null;
  onRefresh: () => void;
}

export function SummaryTab({
  trip,
  members,
  expenses,
  settlementRows,
  currentMember,
  onRefresh,
}: SummaryTabProps) {
  const { toast } = useToast();
  const isAdmin = currentMember?.role === 'admin';
  const isClosed = trip.status === 'closed';
  const factor = Math.pow(10, (CURRENCIES[trip.base_currency] ?? CURRENCIES.INR).minorUnits);

  const [confirmCloseOpen, setConfirmCloseOpen] = React.useState(false);
  const [closing, setClosing] = React.useState(false);
  const [confettiOn, setConfettiOn] = React.useState(false);

  const triggerConfetti = () => {
    setConfettiOn(true);
    setTimeout(() => setConfettiOn(false), 1300);
  };

  const memberMap = React.useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const financeExpenses: FinanceExpense[] = React.useMemo(
    () =>
      expenses.map((e) => ({
        id: e.id,
        title: e.title,
        amount_minor: e.amount_minor,
        category: e.category,
        expense_at: e.expense_at,
        paid_by: e.paid_by,
        split_type: e.split_type,
        is_fixed: e.is_fixed,
        status: e.status,
        participants: (e.expense_participants ?? []).map((p) => ({
          member_id: p.member_id,
          share_minor: p.share_minor,
          explicit_override: p.explicit_override,
        })),
      })),
    [expenses]
  );

  const analysis = React.useMemo(
    () => buildAnalysis(members, financeExpenses, trip.start_date, trip.end_date),
    [members, financeExpenses, trip.start_date, trip.end_date]
  );

  const handleCloseTrip = async () => {
    setClosing(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('close_trip', {
        p_trip_id: trip.id,
        p_settlements: analysis.settlements.map((s) => ({
          from: s.from,
          to: s.to,
          amount: s.amount_minor,
        })),
      });
      if (error) throw error;
      toast('Trip closed & settlement plan locked!', 'success');
      triggerConfetti();
      setConfirmCloseOpen(false);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to close trip', 'error');
    } finally {
      setClosing(false);
    }
  };

  const handleReopenTrip = async () => {
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('reopen_trip', { p_trip_id: trip.id });
      if (error) throw error;
      toast('Trip reopened for editing', 'success');
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to reopen trip', 'error');
    }
  };

  const handleToggleSettled = async (row: SettlementRow) => {
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('toggle_settlement', {
        p_settlement_id: row.id,
        p_settled: !row.settled,
      });
      if (error) throw error;
      if (!row.settled) triggerConfetti();
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update settlement', 'error');
    }
  };

  // Display persisted settlementRows if closed & present, else live analysis.settlements
  const activeTransfers = React.useMemo(() => {
    if (isClosed && settlementRows.length > 0) {
      return settlementRows.map((r) => ({
        id: r.id,
        from: r.from_member,
        to: r.to_member,
        amount_minor: r.amount_minor,
        settled: r.settled,
      }));
    }
    return analysis.settlements.map((s, idx) => ({
      id: `live-${idx}`,
      from: s.from,
      to: s.to,
      amount_minor: s.amount_minor,
      settled: false,
    }));
  }, [isClosed, settlementRows, analysis.settlements]);

  const shareOnWhatsApp = () => {
    const lines = [
      `*${trip.name}* (${trip.origin} → ${trip.destination})`,
      `Total Spend: ${formatMoney(analysis.total_minor, trip.base_currency)}`,
      '',
      '*Settlement Plan:*',
      ...activeTransfers.map((t) => {
        const from = memberMap.get(t.from)?.display_name ?? 'Member';
        const to = memberMap.get(t.to)?.display_name ?? 'Member';
        return `• ${from} pays ${to} ${formatMoney(t.amount_minor, trip.base_currency)}${
          t.settled ? ' (Settled)' : ''
        }`;
      }),
    ];
    window.open(
      `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const exportCsv = () => {
    const header = ['Title', 'Category', 'Date', 'Paid By', 'Amount', 'Status'];
    const rows = expenses.map((e) => [
      `"${e.title.replace(/"/g, '""')}"`,
      e.category,
      e.expense_at,
      `"${memberMap.get(e.paid_by)?.display_name ?? ''}"`,
      (e.amount_minor / factor).toFixed(2),
      e.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${trip.name.toLowerCase().replace(/\s+/g, '-')}-expenses.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const categoryChartData = analysis.by_category.map((c) => ({
    name: c.category.charAt(0).toUpperCase() + c.category.slice(1),
    value: c.amount_minor / factor,
    amount_minor: c.amount_minor,
    percent: c.percent,
  }));

  const dayChartData = analysis.by_day.map((d) => ({
    name: d.label,
    spend: d.amount_minor / factor,
  }));

  const paidConsumedData = analysis.balances.map((b) => ({
    name: b.display_name,
    Paid: b.paid_minor / factor,
    Consumed: b.consumed_minor / factor,
  }));

  return (
    <div className="space-y-6">
      <ConfettiBurst active={confettiOn} />
      {/* Header & Admin Close/Reopen + Exports */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold tracking-tight">Trip Analysis &amp; Settlement</h2>
            <Badge variant={isClosed ? 'secondary' : 'success'}>
              {isClosed ? 'Closed' : 'Live Preview'}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {trip.origin} → {trip.destination} ({trip.start_date} to {trip.end_date})
          </p>
        </div>

        <div className="flex flex-wrap gap-2 no-print">
          <Button size="sm" variant="outline" onClick={exportCsv}>
            <Download className="h-4 w-4" /> CSV
          </Button>
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print / PDF
          </Button>
          {isAdmin &&
            (!isClosed ? (
              <Button size="sm" onClick={() => setConfirmCloseOpen(true)}>
                <Lock className="h-4 w-4" /> Close Trip
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={handleReopenTrip}>
                <Unlock className="h-4 w-4" /> Reopen Trip
              </Button>
            ))}
        </div>
      </div>

      {/* Section 1: Total Cost & Per-Person Spend */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-muted-foreground">Total Trip Spend</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-primary">
              {formatMoney(analysis.total_minor, trip.base_currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-muted-foreground">Avg Spend / Person</p>
            <p className="mt-1 font-mono text-2xl font-extrabold">
              {formatMoney(analysis.per_person_avg_minor, trip.base_currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-muted-foreground">Confirmed Expenses</p>
            <p className="mt-1 font-mono text-2xl font-extrabold">
              {analysis.confirmed_count}
              {analysis.planned_minor > 0 && (
                <span className="ml-2 text-xs font-normal text-amber-600">
                  (+{formatMoney(analysis.planned_minor, trip.base_currency)} planned)
                </span>
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Section 2: Category Donut + Table */}
      <Card>
        <CardHeader>
          <CardTitle>Spending by Category</CardTitle>
        </CardHeader>
        <CardContent>
          {categoryChartData.length === 0 ? (
            <p className="text-xs text-muted-foreground">No confirmed expenses yet.</p>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 items-center">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryChartData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {categoryChartData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2">
                {analysis.by_category.map((c, i) => (
                  <div
                    key={c.category}
                    className="flex items-center justify-between text-xs border-b border-border/60 pb-1.5 last:border-0"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                      />
                      <span className="font-semibold capitalize">{c.category}</span>
                      <span className="text-muted-foreground">({c.percent}%)</span>
                    </div>
                    <span className="font-mono font-bold">
                      {formatMoney(c.amount_minor, trip.base_currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 3: Day-wise Spending Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Day-wise Spending (Day 1–{analysis.by_day.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dayChartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="spend" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Section 4: Paid vs Consumed per Person */}
      <Card>
        <CardHeader>
          <CardTitle>Paid vs Consumed per Person</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={paidConsumedData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Paid" fill="#0d9488" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Consumed" fill="#64748b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 font-semibold">Member</th>
                  <th className="py-2 font-semibold text-right">Paid</th>
                  <th className="py-2 font-semibold text-right">Consumed</th>
                  <th className="py-2 font-semibold text-right">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {analysis.balances.map((b) => (
                  <tr key={b.member_id}>
                    <td className="py-2 font-semibold">{b.display_name}</td>
                    <td className="py-2 text-right money-tabular">
                      {formatMoney(b.paid_minor, trip.base_currency)}
                    </td>
                    <td className="py-2 text-right money-tabular">
                      {formatMoney(b.consumed_minor, trip.base_currency)}
                    </td>
                    <td className="py-2 text-right money-tabular font-bold">
                      <span
                        className={`rounded-lg px-2 py-0.5 ${
                          b.net_minor > 0
                            ? 'money-pos'
                            : b.net_minor < 0
                              ? 'money-neg'
                              : 'text-muted-foreground'
                        }`}
                      >
                        {b.net_minor > 0 ? '+' : ''}
                        {formatMoney(b.net_minor, trip.base_currency)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Section 5: Minimal Settlement Plan */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Minimal Settlement Plan ({activeTransfers.length} transfers)</CardTitle>
          <Button size="sm" variant="outline" onClick={shareOnWhatsApp} className="no-print">
            <Share2 className="h-4 w-4 text-emerald-600" /> WhatsApp Summary
          </Button>
        </CardHeader>
        <CardContent>
          {activeTransfers.length === 0 ? (
            <p className="text-sm text-emerald-600 font-medium">
              All balances are zero — no transfers required!
            </p>
          ) : (
            <div className="space-y-2.5">
              {activeTransfers.map((t, idx) => {
                const fromName = memberMap.get(t.from)?.display_name ?? 'Member';
                const toName = memberMap.get(t.to)?.display_name ?? 'Member';
                const upiAmt = (t.amount_minor / factor).toFixed(2);
                const upiHref = `upi://pay?pn=${encodeURIComponent(
                  toName
                )}&am=${upiAmt}&cu=${trip.base_currency}&tn=${encodeURIComponent(
                  `TripSplit: ${trip.name}`
                )}`;

                const persistedRow = isClosed
                  ? settlementRows.find((r) => r.id === t.id)
                  : undefined;

                return (
                  <m.div
                    key={t.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: MOTION_DURATION.base,
                      delay: staggerDelay(idx, 0.12, 8),
                      ease: MOTION_EASE.enter,
                    }}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border p-3.5 ${
                      t.settled ? 'bg-emerald-500/5 opacity-75' : 'bg-card'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <span className={t.settled ? 'line-through text-muted-foreground' : ''}>
                        {fromName}
                      </span>
                      <svg
                        width="22"
                        height="12"
                        viewBox="0 0 22 12"
                        fill="none"
                        aria-hidden="true"
                      >
                        <m.path
                          d="M1 6H19M15 2L20 6L15 10"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-primary"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{
                            duration: MOTION_DURATION.slow,
                            delay: staggerDelay(idx, 0.12, 8),
                            ease: MOTION_EASE.enter,
                          }}
                        />
                      </svg>
                      <span className={t.settled ? 'line-through text-muted-foreground' : ''}>
                        {toName}
                      </span>
                      <span className="money-tabular font-bold text-primary ml-1">
                        {formatMoney(t.amount_minor, trip.base_currency)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 no-print">
                      {trip.base_currency === 'INR' && (
                        <a
                          href={upiHref}
                          className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
                        >
                          <Smartphone className="h-3.5 w-3.5 text-primary" /> UPI Pay
                        </a>
                      )}
                      {persistedRow && (
                        <Button
                          size="sm"
                          variant={t.settled ? 'secondary' : 'outline'}
                          onClick={() => handleToggleSettled(persistedRow)}
                        >
                          {t.settled ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Settled
                            </>
                          ) : (
                            <>
                              <Circle className="h-3.5 w-3.5" /> Mark settled
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </m.div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Close Trip Confirm */}
      <SheetDialog
        open={confirmCloseOpen}
        onClose={() => setConfirmCloseOpen(false)}
        title="Close this trip?"
        description="Closing locks expenses and route edits and saves the minimal settlement plan. Admins can reopen anytime."
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmCloseOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCloseTrip} disabled={closing}>
            {closing ? 'Closing...' : 'Close Trip & Lock Plan'}
          </Button>
        </div>
      </SheetDialog>
    </div>
  );
}
