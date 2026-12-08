import { describe, it, expect } from 'vitest';
import {
  splitEqual,
  splitPercent,
  splitShares,
  validateExact,
  computeEligibility,
  computeBalances,
  simplifyDebts,
  buildAnalysis,
  formatMoney,
  parseMoneyToMinor,
  minorToInputString,
  type FinanceMember,
  type FinanceExpense,
} from '@/lib/finance';

describe('Finance edge cases', () => {
  it('handles zero amounts across equal, percent, and exact splits', () => {
    expect(splitEqual(0, ['a', 'b'])).toEqual({ a: 0, b: 0 });
    expect(splitPercent(0, { a: 50, b: 50 })).toEqual({
      shares: { a: 0, b: 0 },
      valid: true,
      sumPercent: 100,
    });
    expect(validateExact(0, { a: 0, b: 0 })).toEqual({ valid: true, sum: 0, diff: 0 });
  });

  it('handles a single participant split and balance', () => {
    expect(splitEqual(1001, ['only'])).toEqual({ only: 1001 });
    expect(splitShares(500, { only: 3 })).toEqual({ only: 500 });
    const members: FinanceMember[] = [
      {
        id: 'only',
        display_name: 'Solo',
        role: 'admin',
        joined_at: '2026-12-01T00:00:00Z',
        left_at: null,
      },
    ];
    const expenses: FinanceExpense[] = [
      {
        id: 'e1',
        title: 'Solo meal',
        amount_minor: 500,
        category: 'food',
        expense_at: '2026-12-01T12:00:00Z',
        paid_by: 'only',
        split_type: 'equal',
        is_fixed: false,
        status: 'confirmed',
        participants: [{ member_id: 'only', share_minor: 500, explicit_override: false }],
      },
    ];
    expect(computeBalances(members, expenses)[0].net_minor).toBe(0);
  });

  it('handles very large minor-unit amounts without precision loss', () => {
    const total = 999_999_999;
    const shares = splitEqual(total, ['m1', 'm2', 'm3']);
    expect(shares).toEqual({ m1: 333_333_333, m2: 333_333_333, m3: 333_333_333 });
    expect(Object.values(shares).reduce((a, b) => a + b, 0)).toBe(total);
  });

  it('handles 0-decimal currencies like JPY', () => {
    expect(parseMoneyToMinor('12500', 'JPY')).toBe(12500);
    expect(parseMoneyToMinor('125.5', 'JPY')).toBeNull();
    expect(minorToInputString(12500, 'JPY')).toBe('12500');
    expect(formatMoney(12500, 'JPY')).toContain('12,500');
  });

  it('handles empty groups and all-zero balances', () => {
    expect(simplifyDebts([])).toEqual([]);
    expect(simplifyDebts([{ member_id: 'a', net_minor: 0 }])).toEqual([]);
    const analysis = buildAnalysis([], [], '2026-12-01', '2026-12-03');
    expect(analysis.total_minor).toBe(0);
    expect(analysis.settlements).toEqual([]);
    expect(analysis.by_day).toHaveLength(3);
  });

  it('handles a leaver and a joiner on the same expense boundary', () => {
    const members: FinanceMember[] = [
      {
        id: 'leaver',
        display_name: 'Leaver',
        role: 'member',
        joined_at: '2026-12-01T00:00:00Z',
        left_at: '2026-12-03T12:00:00Z',
      },
      {
        id: 'joiner',
        display_name: 'Joiner',
        role: 'member',
        joined_at: '2026-12-03T12:00:00Z',
        left_at: null,
      },
    ];
    const res = computeEligibility(members, '2026-12-03T12:00:00Z', '2026-12-01');
    expect(res.find((r) => r.member.id === 'leaver')?.eligible).toBe(false);
    expect(res.find((r) => r.member.id === 'joiner')?.eligible).toBe(true);
  });

  it('falls back to greedy for 15+ non-zero members and zeroes all balances', () => {
    const balances = Array.from({ length: 16 }, (_, i) => ({
      member_id: `u${i}`,
      net_minor: i < 8 ? 2500 : -2500,
    }));
    const transfers = simplifyDebts(balances);
    expect(transfers.length).toBe(8);
  });
});
