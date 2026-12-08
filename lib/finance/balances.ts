import type { FinanceExpense, FinanceMember, MemberBalance } from './types';

/**
 * Compute per-member paid, consumed, and net minor-unit balances.
 * Only 'confirmed' expenses count toward balances; 'planned' expenses are excluded.
 * Asserts that the sum of all net balances equals exactly 0.
 */
export function computeBalances(
  members: Pick<FinanceMember, 'id' | 'display_name'>[],
  expenses: FinanceExpense[]
): MemberBalance[] {
  const paid: Record<string, number> = {};
  const consumed: Record<string, number> = {};

  for (const m of members) {
    paid[m.id] = 0;
    consumed[m.id] = 0;
  }

  for (const exp of expenses) {
    if (exp.status !== 'confirmed') continue;

    if (paid[exp.paid_by] === undefined) {
      paid[exp.paid_by] = 0;
    }
    paid[exp.paid_by] += exp.amount_minor;

    let participantSum = 0;
    for (const p of exp.participants) {
      if (consumed[p.member_id] === undefined) {
        consumed[p.member_id] = 0;
      }
      consumed[p.member_id] += p.share_minor;
      participantSum += p.share_minor;
    }

    if (participantSum !== exp.amount_minor) {
      throw new Error(
        `Expense ${exp.id} shares (${participantSum}) do not equal amount (${exp.amount_minor})`
      );
    }
  }

  const balances: MemberBalance[] = members.map((m) => {
    const p = paid[m.id] ?? 0;
    const c = consumed[m.id] ?? 0;
    return {
      member_id: m.id,
      display_name: m.display_name,
      paid_minor: p,
      consumed_minor: c,
      net_minor: p - c,
    };
  });

  const netSum = balances.reduce((acc, b) => acc + b.net_minor, 0);
  if (netSum !== 0) {
    throw new Error(`Invariant violation: sum of net balances is ${netSum}, expected 0`);
  }

  return balances;
}
