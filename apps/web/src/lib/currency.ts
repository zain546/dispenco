export interface SupportedCurrency {
  code: string;
  label: string;
  locale: string;
}

export const DEFAULT_STORE_CURRENCY = 'PKR';

export const SUPPORTED_CURRENCIES: readonly SupportedCurrency[] = [
  { code: 'PKR', label: 'PKR — Pakistani Rupee', locale: 'en-PK' },
  { code: 'INR', label: 'INR — Indian Rupee', locale: 'en-IN' },
  { code: 'USD', label: 'USD — US Dollar', locale: 'en-US' },
  { code: 'AED', label: 'AED — UAE Dirham', locale: 'en-AE' },
  { code: 'SAR', label: 'SAR — Saudi Riyal', locale: 'en-SA' },
] as const;

const CURRENCY_LOCALE_MAP = new Map<string, string>(
  SUPPORTED_CURRENCIES.map((c) => [c.code, c.locale]),
);

export function normalizeCurrencyCode(code?: string | null): string {
  const cleaned = (code || '').trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_STORE_CURRENCY;
}

export function getLocaleForCurrency(code?: string | null): string {
  const normalized = normalizeCurrencyCode(code);
  return CURRENCY_LOCALE_MAP.get(normalized) ?? 'en-US';
}

export function getCurrencyLabel(code?: string | null): string {
  const normalized = normalizeCurrencyCode(code);
  return SUPPORTED_CURRENCIES.find((c) => c.code === normalized)?.label ?? normalized;
}
