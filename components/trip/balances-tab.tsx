'use client';

import * as React from 'react';
import { m } from 'motion/react';
import { ArrowRight, ChevronDown, ChevronUp, Scale, CheckCircle2 } from 'lucide-react';
import { MOTION_DURATION, MOTION_EASE } from '@/lib/motion';
import {
  computeBalances,
  simplifyDebts,
  formatMoney,
  type FinanceExpense,
} from '@/lib/finance';
import type { Trip, TripExpense, TripMember } from '@/lib/supabase/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface BalancesTabProps {
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
}

export function BalancesTab({ trip, members, expenses }: BalancesTabProps) {
  const [expandedMember, setExpandedMember] = React.useState<string | null>(null);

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

  const balances = React.useMemo(
    () => computeBalances(members, financeExpenses),
    [members, financeExpenses]
  );

  const transfers = React.useMemo(() => simplifyDebts(balances), [balances]);
  const maxAbsNet = React.useMemo(
    () => Math.max(1, ...balances.map((b) => Math.abs(b.net_minor))),
    [balances]
  );
  const memberMap = React.useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  return (
    <div className="space-y-6">
      {/* Live Who Owes Whom */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-primary" />
            Who owes whom right now
          </CardTitle>
        </CardHeader>
        <CardContent>
          {transfers.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 p-4 text-sm font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Everyone is settled up! Zero transfers needed.
            </div>
          ) : (
            <div className="space-y-2.5">
              {transfers.map((t, idx) => {
                const fromName = memberMap.get(t.from)?.display_name ?? 'Member';
                const toName = memberMap.get(t.to)?.display_name ?? 'Member';
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-4 py-3"
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <span>{fromName}</span>
                      <ArrowRight className="h-4 w-4 text-primary" />
                      <span>{toName}</span>
                    </div>
                    <span className="money-tabular text-sm font-bold text-primary">
                      {formatMoney(t.amount_minor, trip.base_currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Per-Person Cards + "Why do I owe this?" */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
          Per-Person Breakdown (Tap for details)
        </h3>
        {balances.map((b) => {
          const isExpanded = expandedMember === b.member_id;
          const isPositive = b.net_minor > 0;
          const isNegative = b.net_minor < 0;

          const relatedExpenses = financeExpenses.filter(
            (e) =>
              e.status === 'confirmed' &&
              (e.paid_by === b.member_id ||
                e.participants.some((p) => p.member_id === b.member_id))
          );

          return (
            <Card key={b.member_id}>
              <button
                type="button"
                onClick={() => setExpandedMember(isExpanded ? null : b.member_id)}
                className="w-full p-4 text-left flex items-center justify-between gap-3 cursor-pointer"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base">{b.display_name}</span>
                    <Badge
                      variant={
                        isPositive ? 'success' : isNegative ? 'destructive' : 'secondary'
                      }
                    >
                      {isPositive
                        ? `Gets back ${formatMoney(b.net_minor, trip.base_currency)}`
                        : isNegative
                          ? `Owes ${formatMoney(-b.net_minor, trip.base_currency)}`
                          : 'Settled'}
                    </Badge>
                  </div>
                  <div className="mt-1 flex gap-4 text-xs text-muted-foreground">
                    <span>Paid: {formatMoney(b.paid_minor, trip.base_currency)}</span>
                    <span>Share: {formatMoney(b.consumed_minor, trip.base_currency)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <m.span
                    key={b.net_minor}
                    initial={{ opacity: 0.5, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: MOTION_DURATION.slow, ease: MOTION_EASE.enter }}
                    className={`money-tabular rounded-lg px-2.5 py-1 text-sm font-bold ${
                      isPositive
                        ? 'money-pos'
                        : isNegative
                          ? 'money-neg'
                          : 'text-muted-foreground bg-muted'
                    }`}
                  >
                    {isPositive ? '+' : ''}
                    {formatMoney(b.net_minor, trip.base_currency)}
                  </m.span>
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                  )}
                </div>
              </button>

              {/* Center-anchored animated balance bar */}
              <div className="px-4 pb-3">
                <div className="relative h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div className="absolute left-1/2 top-0 bottom-0 w-px bg-border z-10" />
                  {b.net_minor !== 0 && (
                    <m.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: Math.abs(b.net_minor) / maxAbsNet }}
                      transition={{ duration: MOTION_DURATION.slow, ease: MOTION_EASE.enter }}
                      style={{
                        originX: isPositive ? 0 : 1,
                        left: isPositive ? '50%' : undefined,
                        right: isNegative ? '50%' : undefined,
                        width: '50%',
                      }}
                      className={`absolute top-0 bottom-0 ${
                        isPositive ? 'bg-emerald-600 rounded-r-full' : 'bg-destructive rounded-l-full'
                      }`}
                    />
                  )}
                </div>
              </div>

              {isExpanded && (
                <div className="border-t border-border bg-muted/20 px-4 py-3 space-y-2">
                  <p className="text-xs font-bold text-muted-foreground">
                    Why does {b.display_name} have this balance?
                  </p>
                  {relatedExpenses.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No confirmed expenses yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {relatedExpenses.map((e) => {
                        const paidAmt = e.paid_by === b.member_id ? e.amount_minor : 0;
                        const shareAmt =
                          e.participants.find((p) => p.member_id === b.member_id)?.share_minor ?? 0;
                        const delta = paidAmt - shareAmt;
                        return (
                          <div
                            key={e.id}
                            className="flex items-center justify-between text-xs py-1 border-b border-border/50 last:border-0"
                          >
                            <div>
                              <span className="font-medium">{e.title}</span>
                              <span className="ml-2 text-muted-foreground">
                                (Paid {formatMoney(paidAmt, trip.base_currency)} · Share{' '}
                                {formatMoney(shareAmt, trip.base_currency)})
                              </span>
                            </div>
                            <span
                              className={`font-mono font-bold ${
                                delta >= 0 ? 'text-emerald-600' : 'text-red-600'
                              }`}
                            >
                              {delta >= 0 ? '+' : ''}
                              {formatMoney(delta, trip.base_currency)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
