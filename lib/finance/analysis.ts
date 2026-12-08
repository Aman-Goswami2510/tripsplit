import { computeBalances } from './balances';
import { getTripDayNumber } from './eligibility';
import { simplifyDebts } from './settlement';
import type {
  ExpenseCategory,
  FinanceExpense,
  FinanceMember,
  MemberBalance,
  SettlementTransfer,
} from './types';

export interface CategoryBreakdown {
  category: ExpenseCategory;
  amount_minor: number;
  percent: number;
}

export interface DayBreakdown {
  day: number;
  label: string;
  amount_minor: number;
}

export interface TripAnalysis {
  total_minor: number;
  planned_minor: number;
  per_person_avg_minor: number;
  confirmed_count: number;
  by_category: CategoryBreakdown[];
  by_day: DayBreakdown[];
  balances: MemberBalance[];
  settlements: SettlementTransfer[];
}

const ALL_CATEGORIES: ExpenseCategory[] = [
  'stay',
  'food',
  'transport',
  'activities',
  'shopping',
  'other',
];

export function buildAnalysis(
  members: FinanceMember[],
  expenses: FinanceExpense[],
  tripStartDate: string,
  tripEndDate: string
): TripAnalysis {
  const confirmed = expenses.filter((e) => e.status === 'confirmed');
  const planned = expenses.filter((e) => e.status === 'planned');

  const total_minor = confirmed.reduce((acc, e) => acc + e.amount_minor, 0);
  const planned_minor = planned.reduce((acc, e) => acc + e.amount_minor, 0);
  const per_person_avg_minor = members.length > 0 ? Math.round(total_minor / members.length) : 0;

  // Category breakdown
  const catTotals: Record<ExpenseCategory, number> = {
    stay: 0,
    food: 0,
    transport: 0,
    activities: 0,
    shopping: 0,
    other: 0,
  };
  for (const e of confirmed) {
    catTotals[e.category] = (catTotals[e.category] ?? 0) + e.amount_minor;
  }
  const by_category: CategoryBreakdown[] = ALL_CATEGORIES.map((category) => ({
    category,
    amount_minor: catTotals[category],
    percent: total_minor > 0 ? Math.round((catTotals[category] / total_minor) * 1000) / 10 : 0,
  })).filter((c) => c.amount_minor > 0);

  // Day-wise spending (Day 1..N)
  const [sy, sm, sd] = tripStartDate.split('-').map(Number);
  const [ey, em, ed] = tripEndDate.split('-').map(Number);
  const totalDays = Math.max(
    1,
    Math.floor((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / (24 * 60 * 60 * 1000)) + 1
  );

  const dayMap = new Map<number, number>();
  for (let d = 1; d <= totalDays; d++) dayMap.set(d, 0);

  for (const e of confirmed) {
    const day = getTripDayNumber(e.expense_at, tripStartDate);
    dayMap.set(day, (dayMap.get(day) ?? 0) + e.amount_minor);
  }

  const by_day: DayBreakdown[] = Array.from(dayMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([day, amount_minor]) => ({
      day,
      label: `Day ${day}`,
      amount_minor,
    }));

  const balances = computeBalances(members, expenses);
  const settlements = simplifyDebts(balances);

  return {
    total_minor,
    planned_minor,
    per_person_avg_minor,
    confirmed_count: confirmed.length,
    by_category,
    by_day,
    balances,
    settlements,
  };
}
