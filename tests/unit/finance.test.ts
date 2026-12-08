import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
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
  type FinanceMember,
  type FinanceExpense,
} from '@/lib/finance';

describe('Currency formatting & parsing', () => {
  it('parses and formats INR and JPY minor units accurately', () => {
    expect(parseMoneyToMinor('2400.50', 'INR')).toBe(240050);
    expect(parseMoneyToMinor('9000', 'INR')).toBe(900000);
    expect(parseMoneyToMinor('1500', 'JPY')).toBe(1500);
    expect(parseMoneyToMinor('15.5', 'JPY')).toBeNull();
    expect(formatMoney(900000, 'INR')).toContain('9,000');
    expect(formatMoney(1500, 'JPY')).toContain('1,500');
  });
});

describe('Splitting algorithms (largest-remainder & exact)', () => {
  it('handles equal split remainders deterministically: 100/3, 1/3, 10001/7', () => {
    const s1 = splitEqual(100, ['m2', 'm1', 'm3']);
    expect(s1).toEqual({ m1: 34, m2: 33, m3: 33 });
    expect(Object.values(s1).reduce((a, b) => a + b, 0)).toBe(100);

    const s2 = splitEqual(1, ['c', 'a', 'b']);
    expect(s2).toEqual({ a: 1, b: 0, c: 0 });
    expect(Object.values(s2).reduce((a, b) => a + b, 0)).toBe(1);

    const ids7 = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7'];
    const s3 = splitEqual(10001, ids7);
    // 10001 = 7 * 1428 + 5
    expect(Object.values(s3).filter((v) => v === 1429)).toHaveLength(5);
    expect(Object.values(s3).filter((v) => v === 1428)).toHaveLength(2);
    expect(Object.values(s3).reduce((a, b) => a + b, 0)).toBe(10001);
  });

  it('validates exact splits (exact, under, over)', () => {
    expect(validateExact(1000, { a: 600, b: 400 })).toEqual({ valid: true, sum: 1000, diff: 0 });
    expect(validateExact(1000, { a: 600, b: 300 })).toEqual({ valid: false, sum: 900, diff: 100 });
    expect(validateExact(1000, { a: 600, b: 500 })).toEqual({
      valid: false,
      sum: 1100,
      diff: -100,
    });
  });

  it('computes percent and shares splits with exact sum', () => {
    const p = splitPercent(1000, { a: 33.33, b: 33.33, c: 33.34 });
    expect(p.valid).toBe(true);
    expect(Object.values(p.shares).reduce((a, b) => a + b, 0)).toBe(1000);

    const sh = splitShares(100, { a: 1, b: 2 });
    expect(sh).toEqual({ a: 33, b: 67 });
  });
});

describe('Eligibility: late joiner & early leaver', () => {
  const members: FinanceMember[] = [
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
      left_at: '2026-12-03T10:00:00+05:30',
    },
    {
      id: 'neha',
      display_name: 'Neha',
      role: 'member',
      joined_at: '2026-12-04T09:00:00+05:30',
      left_at: null,
    },
  ];

  it('excludes late joiner before joined_at and includes after', () => {
    const day2 = computeEligibility(members, '2026-12-02T20:00:00+05:30', '2026-12-01');
    expect(day2.find((x) => x.member.id === 'aman')?.eligible).toBe(true);
    expect(day2.find((x) => x.member.id === 'riya')?.eligible).toBe(true);
    expect(day2.find((x) => x.member.id === 'neha')).toMatchObject({
      eligible: false,
      reason: 'Joined Day 4',
    });
  });

  it('excludes early leaver at or after left_at', () => {
    const day3Afternoon = computeEligibility(members, '2026-12-03T14:00:00+05:30', '2026-12-01');
    expect(day3Afternoon.find((x) => x.member.id === 'riya')).toMatchObject({
      eligible: false,
      reason: 'Left Day 3',
    });
  });
});

describe('Balances & Settlement Simplifier', () => {
  it('handles payer in split (no self-debt) and subset splits', () => {
    const members: FinanceMember[] = [
      {
        id: 'a',
        display_name: 'A',
        role: 'admin',
        joined_at: '2026-12-01T00:00:00Z',
        left_at: null,
      },
      {
        id: 'b',
        display_name: 'B',
        role: 'member',
        joined_at: '2026-12-01T00:00:00Z',
        left_at: null,
      },
      {
        id: 'c',
        display_name: 'C',
        role: 'member',
        joined_at: '2026-12-01T00:00:00Z',
        left_at: null,
      },
    ];
    const expenses: FinanceExpense[] = [
      {
        id: 'e1',
        title: 'Coffee for A and B',
        amount_minor: 300,
        category: 'food',
        expense_at: '2026-12-01T10:00:00Z',
        paid_by: 'a',
        split_type: 'equal',
        is_fixed: false,
        status: 'confirmed',
        participants: [
          { member_id: 'a', share_minor: 150, explicit_override: false },
          { member_id: 'b', share_minor: 150, explicit_override: false },
        ],
      },
      {
        id: 'e2',
        title: 'Planned Hotel (not confirmed)',
        amount_minor: 5000,
        category: 'stay',
        expense_at: '2026-12-02T10:00:00Z',
        paid_by: 'c',
        split_type: 'equal',
        is_fixed: true,
        status: 'planned',
        participants: [
          { member_id: 'a', share_minor: 2500, explicit_override: false },
          { member_id: 'c', share_minor: 2500, explicit_override: false },
        ],
      },
    ];

    const balances = computeBalances(members, expenses);
    expect(balances.find((x) => x.member_id === 'a')?.net_minor).toBe(150);
    expect(balances.find((x) => x.member_id === 'b')?.net_minor).toBe(-150);
    expect(balances.find((x) => x.member_id === 'c')?.net_minor).toBe(0);
    expect(balances.reduce((acc, b) => acc + b.net_minor, 0)).toBe(0);

    const transfers = simplifyDebts(balances);
    expect(transfers).toEqual([{ from: 'b', to: 'a', amount_minor: 150 }]);
  });

  it('collapses circular debts A->B->C->A to zero transfers', () => {
    const members: FinanceMember[] = [
      {
        id: 'a',
        display_name: 'A',
        role: 'admin',
        joined_at: '2026-12-01T00:00:00Z',
        left_at: null,
      },
      {
        id: 'b',
        display_name: 'B',
        role: 'member',
        joined_at: '2026-12-01T00:00:00Z',
        left_at: null,
      },
      {
        id: 'c',
        display_name: 'C',
        role: 'member',
        joined_at: '2026-12-01T00:00:00Z',
        left_at: null,
      },
    ];
    const expenses: FinanceExpense[] = [
      {
        id: 'e1',
        title: 'A pays for B',
        amount_minor: 500,
        category: 'food',
        expense_at: '2026-12-01T01:00:00Z',
        paid_by: 'a',
        split_type: 'exact',
        is_fixed: false,
        status: 'confirmed',
        participants: [{ member_id: 'b', share_minor: 500, explicit_override: false }],
      },
      {
        id: 'e2',
        title: 'B pays for C',
        amount_minor: 500,
        category: 'food',
        expense_at: '2026-12-01T02:00:00Z',
        paid_by: 'b',
        split_type: 'exact',
        is_fixed: false,
        status: 'confirmed',
        participants: [{ member_id: 'c', share_minor: 500, explicit_override: false }],
      },
      {
        id: 'e3',
        title: 'C pays for A',
        amount_minor: 500,
        category: 'food',
        expense_at: '2026-12-01T03:00:00Z',
        paid_by: 'c',
        split_type: 'exact',
        is_fixed: false,
        status: 'confirmed',
        participants: [{ member_id: 'a', share_minor: 500, explicit_override: false }],
      },
    ];
    const balances = computeBalances(members, expenses);
    expect(balances.every((b) => b.net_minor === 0)).toBe(true);
    expect(simplifyDebts(balances)).toEqual([]);
  });

  it('finds exact minimum transfers where greedy is suboptimal', () => {
    // Greedy pairs C(-7)->A(+10), D(-6)->B(+7), E(-4)->A(+3)&B(+1) = 4 transfers.
    // Exact DP partitions into {B(+7),C(-7)} (1) and {A(+10),D(-6),E(-4)} (2) = 3 transfers.
    const balances = [
      { member_id: 'A', net_minor: 10 },
      { member_id: 'B', net_minor: 7 },
      { member_id: 'C', net_minor: -7 },
      { member_id: 'D', net_minor: -6 },
      { member_id: 'E', net_minor: -4 },
    ];
    const transfers = simplifyDebts(balances);
    expect(transfers).toHaveLength(3);
  });

  it('handles large-group fallback (> 14 non-zero members) and zeroes all balances', () => {
    const balances = Array.from({ length: 18 }, (_, i) => ({
      member_id: `m${i}`,
      net_minor: i < 9 ? 1000 : -1000,
    }));
    const transfers = simplifyDebts(balances);
    expect(transfers.length).toBeLessThanOrEqual(17);
    expect(transfers.length).toBe(9);
  });

  it('matches the exact Rajasthan Demo Scenario assertions', () => {
    const members: FinanceMember[] = [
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

    const hotelShares = splitEqual(900000, ['aman', 'riya', 'karan']);
    const dinnerShares = splitEqual(240000, ['aman', 'riya', 'karan']);
    const scooterShares = splitEqual(120000, ['aman', 'riya', 'karan', 'neha']);

    expect(hotelShares).toEqual({ aman: 300000, karan: 300000, riya: 300000 });
    expect(dinnerShares).toEqual({ aman: 80000, karan: 80000, riya: 80000 });
    expect(scooterShares).toEqual({ aman: 30000, karan: 30000, neha: 30000, riya: 30000 });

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
      {
        id: 'dinner',
        title: 'Jaipur Dinner',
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
      },
      {
        id: 'scooter',
        title: 'Scooter Rental',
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
      },
    ];

    const analysis = buildAnalysis(members, expenses, '2026-12-01', '2026-12-06');
    expect(analysis.total_minor).toBe(1260000);
    expect(analysis.balances.find((b) => b.member_id === 'aman')?.net_minor).toBe(490000);
    expect(analysis.balances.find((b) => b.member_id === 'riya')?.net_minor).toBe(-170000);
    expect(analysis.balances.find((b) => b.member_id === 'karan')?.net_minor).toBe(-290000);
    expect(analysis.balances.find((b) => b.member_id === 'neha')?.net_minor).toBe(-30000);
    expect(analysis.balances.reduce((acc, b) => acc + b.net_minor, 0)).toBe(0);

    expect(analysis.settlements).toHaveLength(3);
    expect(analysis.settlements).toEqual(
      expect.arrayContaining([
        { from: 'riya', to: 'aman', amount_minor: 170000 },
        { from: 'karan', to: 'aman', amount_minor: 290000 },
        { from: 'neha', to: 'aman', amount_minor: 30000 },
      ])
    );
  });

  it('supports admin explicit override for ineligible members', () => {
    const members: FinanceMember[] = [
      {
        id: 'aman',
        display_name: 'Aman',
        role: 'admin',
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
    const expenses: FinanceExpense[] = [
      {
        id: 'e1',
        title: 'Pre-trip group gear',
        amount_minor: 1000,
        category: 'other',
        expense_at: '2026-12-01T10:00:00+05:30',
        paid_by: 'aman',
        split_type: 'equal',
        is_fixed: false,
        status: 'confirmed',
        participants: [
          { member_id: 'aman', share_minor: 500, explicit_override: false },
          { member_id: 'neha', share_minor: 500, explicit_override: true },
        ],
      },
    ];
    const balances = computeBalances(members, expenses);
    expect(balances.find((b) => b.member_id === 'neha')?.net_minor).toBe(-500);
  });
});

describe('Property tests (fast-check)', () => {
  it('equal split always sums exactly to totalMinor', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.uniqueArray(fc.string({ minLength: 1, maxLength: 12 }), { minLength: 1, maxLength: 20 }),
        (total, ids) => {
          const shares = splitEqual(total, ids);
          const sum = Object.values(shares).reduce((a, b) => a + b, 0);
          expect(sum).toBe(total);
        }
      )
    );
  });

  it('computeBalances nets sum to 0 and simplifyDebts zeroes every balance', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 10 }),
        fc.array(
          fc.record({
            amount: fc.integer({ min: 1, max: 500_000 }),
            payerIdx: fc.integer({ min: 0, max: 9 }),
          }),
          { minLength: 1, maxLength: 15 }
        ),
        (numMembers, rawExpenses) => {
          const members: FinanceMember[] = Array.from({ length: numMembers }, (_, i) => ({
            id: `m${i}`,
            display_name: `Member ${i}`,
            role: i === 0 ? 'admin' : 'member',
            joined_at: '2026-12-01T00:00:00Z',
            left_at: null,
          }));
          const memberIds = members.map((m) => m.id);

          const expenses: FinanceExpense[] = rawExpenses.map((e, idx) => {
            const shares = splitEqual(e.amount, memberIds);
            return {
              id: `e${idx}`,
              title: `Exp ${idx}`,
              amount_minor: e.amount,
              category: 'other',
              expense_at: '2026-12-02T00:00:00Z',
              paid_by: memberIds[e.payerIdx % numMembers],
              split_type: 'equal',
              is_fixed: false,
              status: 'confirmed',
              participants: Object.entries(shares).map(([member_id, share_minor]) => ({
                member_id,
                share_minor,
                explicit_override: false,
              })),
            };
          });

          const balances = computeBalances(members, expenses);
          const netSum = balances.reduce((acc, b) => acc + b.net_minor, 0);
          expect(netSum).toBe(0);

          const transfers = simplifyDebts(balances);
          const finalNet: Record<string, number> = {};
          for (const b of balances) finalNet[b.member_id] = b.net_minor;
          for (const t of transfers) {
            finalNet[t.from] += t.amount_minor;
            finalNet[t.to] -= t.amount_minor;
          }
          for (const val of Object.values(finalNet)) {
            expect(val).toBe(0);
          }
        }
      )
    );
  });
});
