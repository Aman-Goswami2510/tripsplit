'use client';

import * as React from 'react';
import { z } from 'zod';
import { m } from 'motion/react';
import { MOTION_DURATION, MOTION_EASE, PHYSICAL_SPRING } from '@/lib/motion';
import {
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  ShieldAlert,
  Paperclip,
  BedDouble,
  Utensils,
  Car,
  Ticket,
  ShoppingBag,
  Receipt,
} from 'lucide-react';
import {
  CURRENCIES,
  formatMoney,
  minorToInputString,
  parseMoneyToMinor,
  splitEqual,
  splitPercent,
  splitShares,
  validateExact,
  computeEligibility,
  getTripDayNumber,
  type ExpenseCategory,
  type ExpenseStatus,
  type SplitType,
} from '@/lib/finance';
import type { Trip, TripExpense, TripMember, TripStop } from '@/lib/supabase/types';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SheetDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/providers';

const CATEGORY_META: Record<
  ExpenseCategory,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  stay: { label: 'Stay', icon: BedDouble },
  food: { label: 'Food', icon: Utensils },
  transport: { label: 'Transport', icon: Car },
  activities: { label: 'Activities', icon: Ticket },
  shopping: { label: 'Shopping', icon: ShoppingBag },
  other: { label: 'Other', icon: Receipt },
};

const expenseFormSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(160),
  amountMinor: z.number().int().positive('Amount must be greater than 0'),
  category: z.enum(['stay', 'food', 'transport', 'activities', 'shopping', 'other']),
  expenseAt: z.string().min(1),
  paidBy: z.string().uuid(),
});

interface ExpensesTabProps {
  trip: Trip;
  members: TripMember[];
  stops: TripStop[];
  expenses: TripExpense[];
  currentMember: TripMember | null;
  currentUserId: string | null;
  onRefresh: () => void;
  onConflict: () => void;
  openNewSignal?: number;
  focusSearchSignal?: number;
}

function defaultExpenseLocalInput(trip: Trip): string {
  const now = new Date();
  const start = new Date(`${trip.start_date}T00:00:00`);
  const end = new Date(`${trip.end_date}T23:59:59`);
  const clamped = now < start ? start : now > end ? end : now;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${clamped.getFullYear()}-${pad(clamped.getMonth() + 1)}-${pad(
    clamped.getDate()
  )}T${pad(clamped.getHours())}:${pad(clamped.getMinutes())}`;
}

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function ExpensesTab({
  trip,
  members,
  stops,
  expenses,
  currentMember,
  currentUserId,
  onRefresh,
  onConflict,
  openNewSignal,
  focusSearchSignal,
}: ExpensesTabProps) {
  const { toast } = useToast();
  const isAdmin = currentMember?.role === 'admin';
  const isClosed = trip.status === 'closed';
  const currencyCfg = CURRENCIES[trip.base_currency] ?? CURRENCIES.INR;
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [pendingDeleteIds, setPendingDeleteIds] = React.useState<Set<string>>(new Set());

  // Filters
  const [search, setSearch] = React.useState('');
  const [catFilter, setCatFilter] = React.useState<ExpenseCategory | 'all'>('all');
  const [personFilter, setPersonFilter] = React.useState<string>('all');
  const [dayFilter, setDayFilter] = React.useState<string>('all');

  // Form Sheet
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TripExpense | null>(null);
  const [amountStr, setAmountStr] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [category, setCategory] = React.useState<ExpenseCategory>('food');
  const [expenseAtLocal, setExpenseAtLocal] = React.useState(() => defaultExpenseLocalInput(trip));
  const [paidBy, setPaidBy] = React.useState<string>(currentMember?.id ?? members[0]?.id ?? '');
  const [splitType, setSplitType] = React.useState<SplitType>('equal');
  const [isFixed, setIsFixed] = React.useState(false);
  const [status, setStatus] = React.useState<ExpenseStatus>('confirmed');
  const [stopId, setStopId] = React.useState<string>('');
  const [notes, setNotes] = React.useState('');
  const [receiptFile, setReceiptFile] = React.useState<File | null>(null);

  // Participant selection & overrides
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [overrideIds, setOverrideIds] = React.useState<Set<string>>(new Set());
  const [exactInputs, setExactInputs] = React.useState<Record<string, string>>({});
  const [percentInputs, setPercentInputs] = React.useState<Record<string, string>>({});
  const [shareWeights, setShareWeights] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);

  // Delete confirm
  const [confirmDelete, setConfirmDelete] = React.useState<TripExpense | null>(null);

  const memberMap = React.useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const expenseAtIso = React.useMemo(() => {
    const d = new Date(expenseAtLocal);
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }, [expenseAtLocal]);

  const eligibilityList = React.useMemo(
    () => computeEligibility(members, expenseAtIso, trip.start_date),
    [members, expenseAtIso, trip.start_date]
  );

  // Keep selectedIds synced to eligible members when opening new or changing date
  const resetParticipantsForDate = React.useCallback(
    (iso: string) => {
      const list = computeEligibility(members, iso, trip.start_date);
      const nextSel = new Set<string>();
      for (const item of list) {
        if (item.eligible) nextSel.add(item.member.id);
      }
      setSelectedIds(nextSel);
      setOverrideIds(new Set());
    },
    [members, trip.start_date]
  );

  const openNewExpense = React.useCallback(() => {
    const defLocal = defaultExpenseLocalInput(trip);
    setEditing(null);
    setAmountStr('');
    setTitle('');
    setCategory('food');
    setExpenseAtLocal(defLocal);
    setPaidBy(currentMember?.id ?? members[0]?.id ?? '');
    setSplitType('equal');
    setIsFixed(false);
    setStatus('confirmed');
    setStopId('');
    setNotes('');
    setReceiptFile(null);
    setExactInputs({});
    setPercentInputs({});
    setShareWeights({});
    resetParticipantsForDate(new Date(defLocal).toISOString());
    setSheetOpen(true);
  }, [trip, currentMember, members, resetParticipantsForDate]);

  React.useEffect(() => {
    if (openNewSignal && openNewSignal > 0 && !isClosed) {
      queueMicrotask(() => openNewExpense());
    }
  }, [openNewSignal, isClosed, openNewExpense]);

  React.useEffect(() => {
    if (focusSearchSignal && focusSearchSignal > 0) {
      searchInputRef.current?.focus();
    }
  }, [focusSearchSignal]);

  const openEditExpense = (exp: TripExpense) => {
    setEditing(exp);
    setAmountStr(minorToInputString(exp.amount_minor, trip.base_currency));
    setTitle(exp.title);
    setCategory(exp.category);
    setExpenseAtLocal(toLocalInput(exp.expense_at));
    setPaidBy(exp.paid_by);
    setSplitType(exp.split_type);
    setIsFixed(exp.is_fixed);
    setStatus(exp.status);
    setStopId(exp.stop_id ?? '');
    setNotes(exp.notes ?? '');
    setReceiptFile(null);

    const sel = new Set<string>();
    const ov = new Set<string>();
    const ex: Record<string, string> = {};
    for (const p of exp.expense_participants ?? []) {
      sel.add(p.member_id);
      if (p.explicit_override) ov.add(p.member_id);
      ex[p.member_id] = minorToInputString(p.share_minor, trip.base_currency);
    }
    setSelectedIds(sel);
    setOverrideIds(ov);
    setExactInputs(ex);
    setPercentInputs({});
    setShareWeights({});
    setSheetOpen(true);
  };

  const amountMinor = React.useMemo(
    () => parseMoneyToMinor(amountStr, trip.base_currency) ?? 0,
    [amountStr, trip.base_currency]
  );

  const activeParticipantIds = React.useMemo(
    () =>
      eligibilityList
        .filter(
          (e) =>
            selectedIds.has(e.member.id) &&
            (e.eligible || (isAdmin && overrideIds.has(e.member.id)))
        )
        .map((e) => e.member.id),
    [eligibilityList, selectedIds, overrideIds, isAdmin]
  );

  const computedSplit = React.useMemo(() => {
    if (activeParticipantIds.length === 0 || amountMinor <= 0) {
      return {
        shares: {} as Record<string, number>,
        valid: false,
        message: 'Select at least 1 participant',
      };
    }
    if (splitType === 'equal') {
      const shares = splitEqual(amountMinor, activeParticipantIds);
      return { shares, valid: true, message: '' };
    }
    if (splitType === 'exact') {
      const exactMap: Record<string, number> = {};
      for (const id of activeParticipantIds) {
        exactMap[id] = parseMoneyToMinor(exactInputs[id] ?? '0', trip.base_currency) ?? 0;
      }
      const res = validateExact(amountMinor, exactMap);
      return {
        shares: exactMap,
        valid: res.valid,
        message: res.valid
          ? 'Exact match'
          : res.diff > 0
            ? `${formatMoney(res.diff, trip.base_currency)} remaining`
            : `${formatMoney(-res.diff, trip.base_currency)} over total`,
      };
    }
    if (splitType === 'percent') {
      const pctMap: Record<string, number> = {};
      for (const id of activeParticipantIds) {
        pctMap[id] = parseFloat(percentInputs[id] ?? '0') || 0;
      }
      const res = splitPercent(amountMinor, pctMap);
      return {
        shares: res.shares,
        valid: res.valid,
        message: res.valid
          ? '100% allocated'
          : `Total: ${res.sumPercent.toFixed(1)}% (must equal 100%)`,
      };
    }
    // shares
    const wMap: Record<string, number> = {};
    for (const id of activeParticipantIds) {
      wMap[id] = Math.max(0, parseFloat(shareWeights[id] ?? '1') || 0);
    }
    const totalW = Object.values(wMap).reduce((a, b) => a + b, 0);
    if (totalW <= 0) {
      return { shares: {}, valid: false, message: 'Total shares must be > 0' };
    }
    return { shares: splitShares(amountMinor, wMap), valid: true, message: '' };
  }, [
    activeParticipantIds,
    amountMinor,
    splitType,
    exactInputs,
    percentInputs,
    shareWeights,
    trip.base_currency,
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = expenseFormSchema.safeParse({
      title,
      amountMinor,
      category,
      expenseAt: expenseAtIso,
      paidBy,
    });
    if (!parsed.success) {
      toast(parsed.error.issues[0]?.message ?? 'Invalid expense fields', 'error');
      return;
    }
    if (!computedSplit.valid) {
      toast(computedSplit.message || 'Check split amounts', 'error');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      let receiptPath: string | null = editing?.receipt_path ?? null;

      if (receiptFile) {
        try {
          const ext = receiptFile.name.split('.').pop() || 'jpg';
          const path = `${trip.id}/${Date.now()}.${ext}`;
          const { error: upErr } = await supabase.storage
            .from('receipts')
            .upload(path, receiptFile);
          if (!upErr) receiptPath = path;
        } catch {
          // Graceful if storage unavailable
        }
      }

      const participantsPayload = activeParticipantIds.map((memberId) => {
        const elig = eligibilityList.find((x) => x.member.id === memberId);
        return {
          member_id: memberId,
          share_minor: computedSplit.shares[memberId] ?? 0,
          explicit_override: Boolean(elig && !elig.eligible && overrideIds.has(memberId)),
        };
      });

      const { error } = await supabase.rpc('save_expense', {
        p_expense_id: editing?.id ?? null,
        p_trip_id: trip.id,
        p_title: title.trim(),
        p_amount_minor: amountMinor,
        p_category: category,
        p_expense_at: expenseAtIso,
        p_paid_by: paidBy,
        p_split_type: splitType,
        p_is_fixed: isFixed,
        p_status: status,
        p_stop_id: stopId || null,
        p_notes: notes.trim(),
        p_receipt_path: receiptPath,
        p_expected_version: editing?.version ?? null,
        p_participants: participantsPayload,
      });

      if (error) {
        if (error.message.includes('CONFLICT')) {
          onConflict();
          setSheetOpen(false);
          return;
        }
        throw error;
      }

      toast(editing ? 'Expense updated' : 'Expense added', 'success');
      setSheetOpen(false);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save expense', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPlanned = async (exp: TripExpense) => {
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('save_expense', {
        p_expense_id: exp.id,
        p_trip_id: trip.id,
        p_title: exp.title,
        p_amount_minor: exp.amount_minor,
        p_category: exp.category,
        p_expense_at: exp.expense_at,
        p_paid_by: exp.paid_by,
        p_split_type: exp.split_type,
        p_is_fixed: exp.is_fixed,
        p_status: 'confirmed',
        p_stop_id: exp.stop_id,
        p_notes: exp.notes,
        p_receipt_path: exp.receipt_path,
        p_expected_version: exp.version,
        p_participants: (exp.expense_participants ?? []).map((p) => ({
          member_id: p.member_id,
          share_minor: p.share_minor,
          explicit_override: p.explicit_override,
        })),
      });
      if (error) {
        if (error.message.includes('CONFLICT')) {
          onConflict();
          return;
        }
        throw error;
      }
      toast(`Confirmed "${exp.title}"`, 'success');
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to confirm cost', 'error');
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);

    // Soft-delete for 6 seconds with Undo toast before committing to DB
    setPendingDeleteIds((prev) => new Set(prev).add(target.id));

    const timer = setTimeout(async () => {
      try {
        const supabase = createClient();
        const { error } = await supabase.rpc('delete_expense', {
          p_expense_id: target.id,
        });
        if (error) throw error;
        onRefresh();
      } catch (err) {
        setPendingDeleteIds((prev) => {
          const next = new Set(prev);
          next.delete(target.id);
          return next;
        });
        toast(err instanceof Error ? err.message : 'Couldn’t delete expense', 'error');
      }
    }, 6000);

    toast(
      `Deleted “${target.title}”`,
      'info',
      {
        label: 'Undo',
        onClick: () => {
          clearTimeout(timer);
          setPendingDeleteIds((prev) => {
            const next = new Set(prev);
            next.delete(target.id);
            return next;
          });
          toast(`Restored “${target.title}”`, 'success');
        },
      },
      6000
    );
  };

  const filteredExpenses = React.useMemo(() => {
    return expenses.filter((e) => {
      if (pendingDeleteIds.has(e.id)) return false;
      if (catFilter !== 'all' && e.category !== catFilter) return false;
      if (personFilter !== 'all') {
        const involved =
          e.paid_by === personFilter ||
          (e.expense_participants ?? []).some((p) => p.member_id === personFilter);
        if (!involved) return false;
      }
      if (dayFilter !== 'all') {
        const d = String(getTripDayNumber(e.expense_at, trip.start_date));
        if (d !== dayFilter) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!e.title.toLowerCase().includes(q) && !e.notes?.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [expenses, catFilter, personFilter, dayFilter, search, trip.start_date, pendingDeleteIds]);

  const plannedCosts = filteredExpenses.filter((e) => e.status === 'planned');
  const confirmedCosts = filteredExpenses.filter((e) => e.status === 'confirmed');
  const confirmedTotal = confirmedCosts.reduce((acc, e) => acc + e.amount_minor, 0);

  const uniqueDays = React.useMemo(() => {
    const s = new Set(expenses.map((e) => getTripDayNumber(e.expense_at, trip.start_date)));
    return Array.from(s).sort((a, b) => a - b);
  }, [expenses, trip.start_date]);

  return (
    <div className="space-y-5">
      {/* Header + Add */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Expenses</h2>
          <p className="text-xs text-muted-foreground">
            Confirmed total:{' '}
            <strong className="text-foreground">
              {formatMoney(confirmedTotal, trip.base_currency)}
            </strong>{' '}
            ({confirmedCosts.length} items)
          </p>
        </div>
        {!isClosed && (
          <Button onClick={openNewExpense}>
            <Plus className="h-4 w-4" />
            Add Expense
          </Button>
        )}
      </div>

      {/* Search & Filters */}
      <div className="grid gap-2 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search
            className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"
            strokeWidth={1.75}
          />
          <Input
            ref={searchInputRef}
            aria-label="Search expenses"
            placeholder="Search title or notes... (press /)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as ExpenseCategory | 'all')}
          className="h-10 rounded-xl border border-border bg-card px-3 text-xs font-medium"
        >
          <option value="all">All categories</option>
          {(Object.keys(CATEGORY_META) as ExpenseCategory[]).map((c) => (
            <option key={c} value={c}>
              {CATEGORY_META[c].label}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <select
            aria-label="Filter by person"
            value={personFilter}
            onChange={(e) => setPersonFilter(e.target.value)}
            className="h-10 rounded-xl border border-border bg-card px-2 text-xs font-medium"
          >
            <option value="all">Everyone</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by day"
            value={dayFilter}
            onChange={(e) => setDayFilter(e.target.value)}
            className="h-10 rounded-xl border border-border bg-card px-2 text-xs font-medium"
          >
            <option value="all">All days</option>
            {uniqueDays.map((d) => (
              <option key={d} value={String(d)}>
                Day {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Upcoming / Planned Costs */}
      {plannedCosts.length > 0 && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <Clock className="h-3.5 w-3.5" /> Upcoming Costs (not yet in balances)
          </h3>
          {plannedCosts.map((exp) => (
            <ExpenseCard
              key={exp.id}
              exp={exp}
              currency={trip.base_currency}
              tripStartDate={trip.start_date}
              memberMap={memberMap}
              canEdit={!isClosed && (isAdmin || exp.created_by === currentUserId)}
              onEdit={() => openEditExpense(exp)}
              onDelete={() => setConfirmDelete(exp)}
              onConfirm={!isClosed ? () => handleConfirmPlanned(exp) : undefined}
            />
          ))}
        </div>
      )}

      {/* Confirmed Expenses */}
      {confirmedCosts.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No confirmed expenses match your filters. Tap <strong>Add Expense</strong> to log one in
            seconds.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {confirmedCosts.map((exp) => (
            <ExpenseCard
              key={exp.id}
              exp={exp}
              currency={trip.base_currency}
              tripStartDate={trip.start_date}
              memberMap={memberMap}
              canEdit={!isClosed && (isAdmin || exp.created_by === currentUserId)}
              onEdit={() => openEditExpense(exp)}
              onDelete={() => setConfirmDelete(exp)}
            />
          ))}
        </div>
      )}

      {/* Bottom-Sheet Expense Form */}
      <SheetDialog
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? 'Edit Expense' : 'Add Expense'}
        description="Split fairly among eligible travelers on this date."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {/* Big Amount Input */}
          <div className="rounded-2xl border border-border bg-muted/40 p-4 text-center">
            <label
              htmlFor="exp-amount"
              className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
            >
              Amount ({currencyCfg.code})
            </label>
            <div className="mt-1 flex items-center justify-center gap-1">
              <span className="text-2xl font-bold text-muted-foreground">{currencyCfg.symbol}</span>
              <input
                id="exp-amount"
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-44 bg-transparent text-center text-3xl font-extrabold tracking-tight focus:outline-none"
                autoFocus
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-title" className="text-xs font-semibold">
              What was it for?
            </label>
            <Input
              id="exp-title"
              placeholder="e.g. Jaipur Rooftop Dinner"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          {/* Category Chips */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold">Category</span>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(CATEGORY_META) as ExpenseCategory[]).map((c) => {
                const Icon = CATEGORY_META[c].icon;
                const active = category === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-foreground hover:bg-muted'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {CATEGORY_META[c].label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paid by + Date/Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="exp-payer" className="text-xs font-semibold">
                Paid by
              </label>
              <select
                id="exp-payer"
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-border bg-card px-3 text-sm"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.display_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="exp-date" className="text-xs font-semibold">
                Date &amp; Time (Day {getTripDayNumber(expenseAtIso, trip.start_date)})
              </label>
              <Input
                id="exp-date"
                type="datetime-local"
                value={expenseAtLocal}
                onChange={(e) => {
                  setExpenseAtLocal(e.target.value);
                  const d = new Date(e.target.value);
                  if (!Number.isNaN(d.getTime()) && !editing) {
                    resetParticipantsForDate(d.toISOString());
                  }
                }}
                required
              />
            </div>
          </div>

          {/* Split Type Tabs */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Split Method</span>
              {computedSplit.message && (
                <span
                  className={`text-xs font-semibold ${
                    computedSplit.valid ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {computedSplit.message}
                </span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1">
              {(['equal', 'exact', 'percent', 'shares'] as SplitType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSplitType(t)}
                  className={`rounded-lg py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    splitType === t ? 'bg-card text-foreground shadow-2xs' : 'text-muted-foreground'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Participants with Eligibility */}
            <div className="divide-y divide-border rounded-xl border border-border">
              {eligibilityList.map(({ member, eligible, reason }) => {
                const isOverridden = overrideIds.has(member.id);
                const checked =
                  selectedIds.has(member.id) && (eligible || (isAdmin && isOverridden));
                const shareMinor = computedSplit.shares[member.id] ?? 0;

                return (
                  <div
                    key={member.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 ${
                      !eligible && !isOverridden ? 'opacity-55 bg-muted/30' : ''
                    }`}
                  >
                    <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!eligible && !isOverridden}
                        onChange={(e) => {
                          const next = new Set(selectedIds);
                          if (e.target.checked) next.add(member.id);
                          else next.delete(member.id);
                          setSelectedIds(next);
                        }}
                        className="h-4 w-4 rounded accent-primary"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium truncate">
                            {member.display_name}
                          </span>
                          {!eligible && reason && (
                            <Badge variant="secondary" className="text-[10px]">
                              {reason}
                            </Badge>
                          )}
                          {!eligible && isOverridden && (
                            <Badge variant="warning" className="text-[10px]">
                              Override
                            </Badge>
                          )}
                        </div>
                      </div>
                    </label>

                    {!eligible && isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextOv = new Set(overrideIds);
                          const nextSel = new Set(selectedIds);
                          if (nextOv.has(member.id)) {
                            nextOv.delete(member.id);
                            nextSel.delete(member.id);
                          } else {
                            nextOv.add(member.id);
                            nextSel.add(member.id);
                          }
                          setOverrideIds(nextOv);
                          setSelectedIds(nextSel);
                        }}
                        className="text-[11px] font-semibold text-primary hover:underline cursor-pointer shrink-0"
                      >
                        {isOverridden ? 'Remove override' : 'Include anyway'}
                      </button>
                    )}

                    {checked && (
                      <div className="flex items-center gap-2 shrink-0">
                        {splitType === 'exact' && (
                          <Input
                            type="text"
                            inputMode="decimal"
                            className="h-8 w-20 text-right text-xs"
                            placeholder="0"
                            value={exactInputs[member.id] ?? ''}
                            onChange={(e) =>
                              setExactInputs((prev) => ({ ...prev, [member.id]: e.target.value }))
                            }
                          />
                        )}
                        {splitType === 'percent' && (
                          <Input
                            type="number"
                            step="0.1"
                            className="h-8 w-16 text-right text-xs"
                            placeholder="%"
                            value={percentInputs[member.id] ?? ''}
                            onChange={(e) =>
                              setPercentInputs((prev) => ({
                                ...prev,
                                [member.id]: e.target.value,
                              }))
                            }
                          />
                        )}
                        {splitType === 'shares' && (
                          <Input
                            type="number"
                            min="0"
                            step="1"
                            className="h-8 w-16 text-right text-xs"
                            placeholder="1"
                            value={shareWeights[member.id] ?? '1'}
                            onChange={(e) =>
                              setShareWeights((prev) => ({ ...prev, [member.id]: e.target.value }))
                            }
                          />
                        )}
                        <m.span
                          key={shareMinor}
                          initial={{ scale: 0.96, opacity: 0.7 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE.enter }}
                          className="money-tabular text-xs font-bold min-w-[64px] text-right"
                        >
                          {formatMoney(shareMinor, trip.base_currency)}
                        </m.span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Fixed / Planned toggles + Stop + Notes */}
          <div className="flex flex-wrap gap-3 rounded-xl border border-border p-3">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={isFixed}
                onChange={(e) => setIsFixed(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Fixed / pre-booked cost
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={status === 'planned'}
                onChange={(e) => setStatus(e.target.checked ? 'planned' : 'confirmed')}
                className="h-4 w-4 accent-primary"
              />
              Save as Planned (Upcoming)
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="exp-stop" className="text-xs font-semibold">
                Stop (optional)
              </label>
              <select
                id="exp-stop"
                value={stopId}
                onChange={(e) => setStopId(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-border bg-card px-3 text-sm"
              >
                <option value="">None</option>
                {stops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="exp-receipt"
                className="text-xs font-semibold flex items-center gap-1"
              >
                <Paperclip className="h-3.5 w-3.5" /> Receipt image (optional)
              </label>
              <Input
                id="exp-receipt"
                type="file"
                accept="image/*"
                onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-notes" className="text-xs font-semibold">
              Notes (optional)
            </label>
            <Textarea
              id="exp-notes"
              placeholder="Bill details..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={saving || !computedSplit.valid}
          >
            {saving ? 'Saving...' : editing ? 'Update Expense' : 'Save Expense'}
          </Button>
        </form>
      </SheetDialog>

      {/* Delete Confirm */}
      <SheetDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Delete expense?"
        description={`Delete "${confirmDelete?.title}"? Balances will recalculate immediately.`}
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmDelete(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete}>
            Delete
          </Button>
        </div>
      </SheetDialog>
    </div>
  );
}

function ExpenseCard({
  exp,
  currency,
  tripStartDate,
  memberMap,
  canEdit,
  onEdit,
  onDelete,
  onConfirm,
}: {
  exp: TripExpense;
  currency: Trip['base_currency'];
  tripStartDate: string;
  memberMap: Map<string, TripMember>;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onConfirm?: () => void;
}) {
  const Icon = CATEGORY_META[exp.category]?.icon ?? Receipt;
  const payer = memberMap.get(exp.paid_by)?.display_name ?? 'Unknown';
  const dayNum = getTripDayNumber(exp.expense_at, tripStartDate);
  const hasOverride = (exp.expense_participants ?? []).some((p) => p.explicit_override);

  return (
    <m.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        layout: PHYSICAL_SPRING,
        duration: MOTION_DURATION.base,
        ease: MOTION_EASE.enter,
      }}
    >
      <Card className="transition-shadow hover:shadow-md">
        <CardContent className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-sm truncate">{exp.title}</span>
                <Badge variant="secondary" className="text-[10px]">
                  Day {dayNum}
                </Badge>
                {exp.is_fixed && (
                  <Badge variant="outline" className="text-[10px]">
                    Fixed
                  </Badge>
                )}
                {hasOverride && (
                  <Badge variant="warning" className="text-[10px]">
                    <ShieldAlert className="h-2.5 w-2.5" /> Override
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Paid by <strong className="text-foreground">{payer}</strong> · Split{' '}
                {(exp.expense_participants ?? []).length} ways ({exp.split_type})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right">
              <div className="money-tabular text-sm font-bold">
                {formatMoney(exp.amount_minor, currency)}
              </div>
              {onConfirm && (
                <Button
                  size="sm"
                  variant="default"
                  className="mt-1 h-7 text-[11px]"
                  onClick={onConfirm}
                >
                  <CheckCircle2 className="h-3 w-3" /> Confirm
                </Button>
              )}
            </div>
            {canEdit && (
              <div className="flex items-center">
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={onEdit}
                  aria-label={`Edit ${exp.title}`}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={onDelete}
                  aria-label={`Delete ${exp.title}`}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </m.div>
  );
}
