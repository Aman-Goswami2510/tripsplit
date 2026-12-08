/**
 * Shared date, time, and currency display helpers for TripSplit.
 * Centralizes Asia/Kolkata formatting and datetime-local input conversions.
 */

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Format a Date into `YYYY-MM-DDTHH:mm` for `<input type="datetime-local">`. */
export function dateToLocalInput(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}`;
}

/** Convert an ISO timestamp string to `YYYY-MM-DDTHH:mm`, or empty string if invalid. */
export function isoToLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return dateToLocalInput(d);
}

/** Format an ISO timestamp in `Asia/Kolkata` with short month, day, and 24h/12h time. */
export function formatIstDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: DEFAULT_TIMEZONE,
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Format an ISO timestamp in `Asia/Kolkata` as time only. */
export function formatIstTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    timeZone: DEFAULT_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Return a safe error message from an unknown thrown value. */
export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
