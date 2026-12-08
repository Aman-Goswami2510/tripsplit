import { describe, it, expect } from 'vitest';
import {
  dateToLocalInput,
  isoToLocalInput,
  formatIstDateTime,
  formatIstTime,
  getErrorMessage,
} from '@/lib/format';

describe('Shared format helpers', () => {
  it('formats dates and ISO strings for datetime-local inputs', () => {
    const d = new Date(2026, 11, 2, 9, 5);
    expect(dateToLocalInput(d)).toBe('2026-12-02T09:05');
    expect(isoToLocalInput(null)).toBe('');
    expect(isoToLocalInput('not-a-date')).toBe('');
    expect(isoToLocalInput(d.toISOString())).toBe('2026-12-02T09:05');
  });

  it('formats IST date/time strings', () => {
    const iso = '2026-12-01T08:00:00+05:30';
    expect(formatIstDateTime(iso)).toContain('Dec');
    expect(formatIstTime(iso)).toMatch(/\d{1,2}:\d{2}/);
  });

  it('extracts safe error messages', () => {
    expect(getErrorMessage(new Error('Boom'), 'Fallback')).toBe('Boom');
    expect(getErrorMessage('string-err', 'Fallback')).toBe('Fallback');
  });
});
