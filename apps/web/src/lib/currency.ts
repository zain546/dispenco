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

const TIMEZONE_CURRENCY_MAP: Record<string, string> = {
  'Asia/Karachi': 'PKR',
  'Asia/Kolkata': 'INR',
  'Asia/Calcutta': 'INR',
  'Asia/Dubai': 'AED',
  'Asia/Riyadh': 'SAR',
};

const REGION_CURRENCY_MAP: Record<string, string> = {
  PK: 'PKR',
  IN: 'INR',
  AE: 'AED',
  SA: 'SAR',
  US: 'USD',
};

const ADDRESS_PLACEHOLDER_MAP: Record<string, string> = {
  PKR: 'e.g. Blue Area, Islamabad',
  INR: 'e.g. MG Road, Bengaluru',
  AED: 'e.g. Al Rigga Road, Dubai',
  SAR: 'e.g. Olaya Street, Riyadh',
  USD: 'e.g. 123 Main Street, Austin',
};

/**
 * Best-effort client-side currency suggestion from browser timezone and locale.
 * Returns DEFAULT_STORE_CURRENCY on the server to keep SSR deterministic.
 */
export function detectDefaultCurrency(): string {
  if (typeof window === 'undefined') {
    return DEFAULT_STORE_CURRENCY;
  }

  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timeZone) {
      if (TIMEZONE_CURRENCY_MAP[timeZone]) {
        return TIMEZONE_CURRENCY_MAP[timeZone];
      }
      if (timeZone.startsWith('America/')) {
        return 'USD';
      }
    }
  } catch {
    /* Fall through to locale check */
  }

  try {
    const lang = navigator.language || '';
    const region = lang.split('-')[1]?.toUpperCase();
    if (region && REGION_CURRENCY_MAP[region]) {
      return REGION_CURRENCY_MAP[region];
    }
  } catch {
    /* Fall through to default */
  }

  return DEFAULT_STORE_CURRENCY;
}

export function getAddressPlaceholderForCurrency(code?: string | null): string {
  const normalized = normalizeCurrencyCode(code);
  return ADDRESS_PLACEHOLDER_MAP[normalized] ?? 'e.g. Main Market, City';
}
