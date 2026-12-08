import type { FinanceMember } from './types';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Compute 1-based "Day N" in Asia/Kolkata relative to trip start_date (YYYY-MM-DD).
 */
export function getTripDayNumber(isoTimestamp: string, tripStartDate: string): number {
  const expMs = new Date(isoTimestamp).getTime() + IST_OFFSET_MS;
  const expDate = new Date(expMs);
  const expUtcMidnight = Date.UTC(
    expDate.getUTCFullYear(),
    expDate.getUTCMonth(),
    expDate.getUTCDate()
  );

  const [y, m, d] = tripStartDate.split('-').map(Number);
  const startUtcMidnight = Date.UTC(y, m - 1, d);

  const diffDays = Math.floor((expUtcMidnight - startUtcMidnight) / (24 * 60 * 60 * 1000));
  return Math.max(1, diffDays + 1);
}

export function isMemberEligible(
  member: Pick<FinanceMember, 'joined_at' | 'left_at'>,
  expenseAt: string
): boolean {
  const expMs = new Date(expenseAt).getTime();
  const joinedMs = new Date(member.joined_at).getTime();
  if (expMs < joinedMs) return false;
  if (member.left_at !== null) {
    const leftMs = new Date(member.left_at).getTime();
    if (expMs >= leftMs) return false;
  }
  return true;
}

export function getEligibilityReason(
  member: Pick<FinanceMember, 'joined_at' | 'left_at'>,
  expenseAt: string,
  tripStartDate: string
): string | null {
  const expMs = new Date(expenseAt).getTime();
  const joinedMs = new Date(member.joined_at).getTime();
  if (expMs < joinedMs) {
    const day = getTripDayNumber(member.joined_at, tripStartDate);
    return `Joined Day ${day}`;
  }
  if (member.left_at !== null) {
    const leftMs = new Date(member.left_at).getTime();
    if (expMs >= leftMs) {
      const day = getTripDayNumber(member.left_at, tripStartDate);
      return `Left Day ${day}`;
    }
  }
  return null;
}

export interface MemberEligibility {
  member: FinanceMember;
  eligible: boolean;
  reason: string | null;
}

export function computeEligibility(
  members: FinanceMember[],
  expenseAt: string,
  tripStartDate: string
): MemberEligibility[] {
  return members.map((member) => ({
    member,
    eligible: isMemberEligible(member, expenseAt),
    reason: getEligibilityReason(member, expenseAt, tripStartDate),
  }));
}
