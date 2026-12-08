/**
 * Deterministic equal split using the largest-remainder method.
 * Sorts member IDs lexicographically ascending so the +1 minor-unit
 * remainder allocation is 100% deterministic across clients and DB.
 */
export function splitEqual(totalMinor: number, memberIds: string[]): Record<string, number> {
  if (!Number.isInteger(totalMinor) || totalMinor < 0) {
    throw new Error('totalMinor must be a non-negative integer');
  }
  const uniqueIds = Array.from(new Set(memberIds)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const n = uniqueIds.length;
  if (n === 0) {
    throw new Error('At least one participant is required');
  }

  const base = Math.floor(totalMinor / n);
  const remainder = totalMinor % n;

  const result: Record<string, number> = Object.create(null) as Record<string, number>;
  for (let i = 0; i < n; i++) {
    result[uniqueIds[i]] = base + (i < remainder ? 1 : 0);
  }
  return result;
}

/**
 * Largest-remainder allocation for arbitrary non-negative integer or decimal weights.
 */
function allocateByWeights(
  totalMinor: number,
  weights: Record<string, number>
): Record<string, number> {
  if (!Number.isInteger(totalMinor) || totalMinor < 0) {
    throw new Error('totalMinor must be a non-negative integer');
  }
  const ids = Object.keys(weights).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (ids.length === 0) {
    throw new Error('At least one participant is required');
  }

  const totalWeight = ids.reduce((acc, id) => acc + Math.max(0, weights[id] ?? 0), 0);
  if (totalWeight <= 0) {
    throw new Error('Total weight must be greater than zero');
  }

  const items = ids.map((id) => {
    const w = Math.max(0, weights[id] ?? 0);
    const exact = (totalMinor * w) / totalWeight;
    const floored = Math.floor(exact);
    return { id, floored, rem: exact - floored };
  });

  const allocated = items.reduce((acc, item) => acc + item.floored, 0);
  const remaining = totalMinor - allocated;

  // Sort by largest fractional remainder desc, then member id asc for determinism
  const byRemainder = [...items].sort((a, b) => {
    if (Math.abs(b.rem - a.rem) > 1e-9) return b.rem - a.rem;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const result: Record<string, number> = {};
  for (const item of items) {
    result[item.id] = item.floored;
  }
  for (let i = 0; i < remaining; i++) {
    result[byRemainder[i % byRemainder.length].id] += 1;
  }

  return result;
}

export function splitPercent(
  totalMinor: number,
  percents: Record<string, number>
): { shares: Record<string, number>; valid: boolean; sumPercent: number } {
  const ids = Object.keys(percents);
  const sumPercent = ids.reduce((acc, id) => acc + (percents[id] ?? 0), 0);
  const valid =
    ids.length > 0 &&
    Math.abs(sumPercent - 100) < 0.01 &&
    ids.every((id) => (percents[id] ?? 0) >= 0);

  if (!valid || totalMinor === 0) {
    const zeros: Record<string, number> = {};
    for (const id of ids) zeros[id] = 0;
    return { shares: zeros, valid: totalMinor === 0 && valid, sumPercent };
  }

  return {
    shares: allocateByWeights(totalMinor, percents),
    valid: true,
    sumPercent,
  };
}

export function splitShares(
  totalMinor: number,
  weights: Record<string, number>
): Record<string, number> {
  return allocateByWeights(totalMinor, weights);
}

export function validateExact(
  totalMinor: number,
  exactShares: Record<string, number>
): { valid: boolean; sum: number; diff: number } {
  const values = Object.values(exactShares);
  const allValidInts = values.every((v) => Number.isInteger(v) && v >= 0);
  const sum = values.reduce((acc, v) => acc + v, 0);
  const diff = totalMinor - sum;
  return {
    valid: allValidInts && values.length > 0 && diff === 0,
    sum,
    diff,
  };
}
