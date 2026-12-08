import type { CurrencyCode } from './types';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  minorUnits: number;
  locale: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', minorUnits: 2, locale: 'en-IN' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', minorUnits: 2, locale: 'en-US' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', minorUnits: 2, locale: 'en-IE' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', minorUnits: 2, locale: 'en-GB' },
  AED: { code: 'AED', symbol: 'AED', name: 'UAE Dirham', minorUnits: 2, locale: 'en-AE' },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', minorUnits: 0, locale: 'ja-JP' },
};

export function getMinorFactor(currency: CurrencyCode): number {
  const units = CURRENCIES[currency]?.minorUnits ?? 2;
  return Math.pow(10, units);
}

/**
 * Format integer minor units into a localized currency string.
 * Only converts to major units at the display boundary.
 */
export function formatMoney(amountMinor: number, currency: CurrencyCode = 'INR'): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES.INR;
  const factor = Math.pow(10, cfg.minorUnits);
  const major = amountMinor / factor;
  const isWhole = amountMinor % factor === 0;

  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.code,
    minimumFractionDigits: isWhole ? 0 : cfg.minorUnits,
    maximumFractionDigits: cfg.minorUnits,
  }).format(major);
}

/**
 * Parse a decimal string (e.g. "2400.50") into integer minor units without float drift.
 */
export function parseMoneyToMinor(raw: string, currency: CurrencyCode = 'INR'): number | null {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) return null;

  const units = CURRENCIES[currency]?.minorUnits ?? 2;
  const [wholePart, fracPart = ''] = cleaned.split('.');

  if (units === 0) {
    if (fracPart.length > 0 && Number(fracPart) !== 0) return null;
    const val = Number(wholePart);
    return Number.isSafeInteger(val) ? val : null;
  }

  if (fracPart.length > units) {
    // Reject more fractional digits than currency supports unless trailing zeros
    const extra = fracPart.slice(units);
    if (!/^0+$/.test(extra)) return null;
  }

  const paddedFrac = fracPart.slice(0, units).padEnd(units, '0');
  const minor = Number(wholePart) * Math.pow(10, units) + Number(paddedFrac);
  return Number.isSafeInteger(minor) ? minor : null;
}

export function minorToInputString(amountMinor: number, currency: CurrencyCode = 'INR'): string {
  const units = CURRENCIES[currency]?.minorUnits ?? 2;
  const factor = Math.pow(10, units);
  if (units === 0) return String(amountMinor);
  if (amountMinor % factor === 0) return String(amountMinor / factor);
  return (amountMinor / factor).toFixed(units);
}
