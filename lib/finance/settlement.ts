import type { SettlementTransfer } from './types';

interface NetItem {
  member_id: string;
  net_minor: number;
}

/**
 * Greedy settlement for a zero-sum subset of balances.
 * Produces at most (k - 1) transfers for k non-zero members.
 */
function greedySettle(items: NetItem[]): SettlementTransfer[] {
  const debtors = items
    .filter((i) => i.net_minor < 0)
    .map((i) => ({ id: i.member_id, amt: -i.net_minor }))
    .sort((a, b) => b.amt - a.amt || (a.id < b.id ? -1 : 1));

  const creditors = items
    .filter((i) => i.net_minor > 0)
    .map((i) => ({ id: i.member_id, amt: i.net_minor }))
    .sort((a, b) => b.amt - a.amt || (a.id < b.id ? -1 : 1));

  const transfers: SettlementTransfer[] = [];
  let di = 0;
  let ci = 0;

  while (di < debtors.length && ci < creditors.length) {
    const d = debtors[di];
    const c = creditors[ci];
    const pay = Math.min(d.amt, c.amt);

    if (pay > 0) {
      transfers.push({ from: d.id, to: c.id, amount_minor: pay });
      d.amt -= pay;
      c.amt -= pay;
    }

    if (d.amt === 0) di++;
    if (c.amt === 0) ci++;
  }

  return transfers;
}

/**
 * Exact minimum-transfer settlement via bitmask DP over zero-sum subsets
 * when non-zero members <= 14, with greedy max-creditor/max-debtor fallback above that.
 * Verifies that applying the output transfers zeroes every balance.
 */
export function simplifyDebts(balances: NetItem[]): SettlementTransfer[] {
  const nonZero = balances
    .filter((b) => b.net_minor !== 0)
    .map((b) => ({ member_id: b.member_id, net_minor: b.net_minor }))
    .sort((a, b) => (a.member_id < b.member_id ? -1 : a.member_id > b.member_id ? 1 : 0));

  const n = nonZero.length;
  if (n === 0) return [];

  const totalNet = nonZero.reduce((acc, b) => acc + b.net_minor, 0);
  if (totalNet !== 0) {
    throw new Error(`Cannot simplify non-zero-sum balances (sum = ${totalNet})`);
  }

  let transfers: SettlementTransfer[];

  if (n > 14) {
    transfers = greedySettle(nonZero);
  } else {
    const totalMasks = 1 << n;
    const subsetSum = new Int32Array(totalMasks);
    // Use standard JS number array for safety with large minor units (> 2^31)
    const sums = new Array<number>(totalMasks).fill(0);
    for (let mask = 1; mask < totalMasks; mask++) {
      const lsb = mask & -mask;
      const bit = Math.clz32(lsb) ^ 31;
      sums[mask] = sums[mask ^ lsb] + nonZero[bit].net_minor;
    }
    void subsetSum;

    // dp[mask] = maximum number of disjoint zero-sum subsets partitioning `mask`
    const dp = new Int16Array(totalMasks).fill(-1);
    const parentSub = new Int32Array(totalMasks).fill(0);
    dp[0] = 0;

    for (let mask = 1; mask < totalMasks; mask++) {
      if (sums[mask] !== 0) continue;
      // Base case: mask itself is 1 zero-sum group
      dp[mask] = 1;
      parentSub[mask] = mask;

      // Try splitting mask into sub + (mask ^ sub)
      for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
        if (sums[sub] === 0 && dp[mask ^ sub] > 0) {
          const candidate = 1 + dp[mask ^ sub];
          if (candidate > dp[mask]) {
            dp[mask] = candidate;
            parentSub[mask] = sub;
          }
        }
      }
    }

    // Reconstruct the partition of fullMask into minimal zero-sum groups
    transfers = [];
    let cur = totalMasks - 1;
    while (cur > 0) {
      const groupMask = parentSub[cur];
      const groupItems: NetItem[] = [];
      for (let i = 0; i < n; i++) {
        if ((groupMask & (1 << i)) !== 0) {
          groupItems.push(nonZero[i]);
        }
      }
      transfers.push(...greedySettle(groupItems));
      cur ^= groupMask;
    }
  }

  // Verify applying transfers zeroes every balance
  const check: Record<string, number> = {};
  for (const b of nonZero) check[b.member_id] = b.net_minor;
  for (const t of transfers) {
    check[t.from] += t.amount_minor;
    check[t.to] -= t.amount_minor;
  }
  for (const [id, rem] of Object.entries(check)) {
    if (rem !== 0) {
      throw new Error(`Settlement verification failed for ${id}: remaining ${rem}`);
    }
  }

  return transfers;
}
