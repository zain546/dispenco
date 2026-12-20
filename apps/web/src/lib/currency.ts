export type CurrencyRegion =
  | 'South Asia'
  | 'Middle East'
  | 'Africa'
  | 'Southeast Asia'
  | 'Global';

export interface SupportedCurrency {
  code: string;
  label: string;
  locale: string;
  region: CurrencyRegion;
  keywords: readonly string[];
}

export const DEFAULT_STORE_CURRENCY = 'PKR';

export const CURRENCY_REGIONS: readonly CurrencyRegion[] = [
  'South Asia',
  'Middle East',
  'Africa',
  'Southeast Asia',
  'Global',
] as const;

export const SUPPORTED_CURRENCIES: readonly SupportedCurrency[] = [
  // South Asia (core retail chemist & loose-unit dispensing workflow)
  { code: 'PKR', label: 'PKR — Pakistani Rupee', locale: 'en-PK', region: 'South Asia', keywords: ['Pakistan', 'Rupee', 'Rs'] },
  { code: 'INR', label: 'INR — Indian Rupee', locale: 'en-IN', region: 'South Asia', keywords: ['India', 'Rupee', 'Bharat', 'Rs'] },
  { code: 'BDT', label: 'BDT — Bangladeshi Taka', locale: 'en-BD', region: 'South Asia', keywords: ['Bangladesh', 'Taka', 'Dhaka'] },
  { code: 'LKR', label: 'LKR — Sri Lankan Rupee', locale: 'en-LK', region: 'South Asia', keywords: ['Sri Lanka', 'Rupee', 'Colombo'] },
  { code: 'NPR', label: 'NPR — Nepalese Rupee', locale: 'en-NP', region: 'South Asia', keywords: ['Nepal', 'Rupee', 'Kathmandu'] },

  // Middle East / GCC
  { code: 'AED', label: 'AED — UAE Dirham', locale: 'en-AE', region: 'Middle East', keywords: ['UAE', 'United Arab Emirates', 'Dubai', 'Abu Dhabi', 'Dirham'] },
  { code: 'SAR', label: 'SAR — Saudi Riyal', locale: 'en-SA', region: 'Middle East', keywords: ['Saudi Arabia', 'KSA', 'Riyadh', 'Jeddah', 'Riyal'] },
  { code: 'QAR', label: 'QAR — Qatari Riyal', locale: 'en-QA', region: 'Middle East', keywords: ['Qatar', 'Doha', 'Riyal'] },
  { code: 'KWD', label: 'KWD — Kuwaiti Dinar', locale: 'en-KW', region: 'Middle East', keywords: ['Kuwait', 'Dinar'] },
  { code: 'OMR', label: 'OMR — Omani Rial', locale: 'en-OM', region: 'Middle East', keywords: ['Oman', 'Muscat', 'Rial'] },
  { code: 'BHD', label: 'BHD — Bahraini Dinar', locale: 'en-BH', region: 'Middle East', keywords: ['Bahrain', 'Manama', 'Dinar'] },

  // Africa (high-growth offline-resilient retail pharmacies & clinics)
  { code: 'KES', label: 'KES — Kenyan Shilling', locale: 'en-KE', region: 'Africa', keywords: ['Kenya', 'Nairobi', 'Shilling'] },
  { code: 'NGN', label: 'NGN — Nigerian Naira', locale: 'en-NG', region: 'Africa', keywords: ['Nigeria', 'Lagos', 'Naira'] },
  { code: 'GHS', label: 'GHS — Ghanaian Cedi', locale: 'en-GH', region: 'Africa', keywords: ['Ghana', 'Accra', 'Cedi'] },
  { code: 'ZAR', label: 'ZAR — South African Rand', locale: 'en-ZA', region: 'Africa', keywords: ['South Africa', 'Rand', 'Johannesburg'] },
  { code: 'EGP', label: 'EGP — Egyptian Pound', locale: 'en-EG', region: 'Africa', keywords: ['Egypt', 'Cairo', 'Pound'] },

  // Southeast Asia
  { code: 'PHP', label: 'PHP — Philippine Peso', locale: 'en-PH', region: 'Southeast Asia', keywords: ['Philippines', 'Manila', 'Peso'] },
  { code: 'MYR', label: 'MYR — Malaysian Ringgit', locale: 'en-MY', region: 'Southeast Asia', keywords: ['Malaysia', 'Kuala Lumpur', 'Ringgit'] },
  { code: 'IDR', label: 'IDR — Indonesian Rupiah', locale: 'id-ID', region: 'Southeast Asia', keywords: ['Indonesia', 'Jakarta', 'Rupiah'] },
  { code: 'SGD', label: 'SGD — Singapore Dollar', locale: 'en-SG', region: 'Southeast Asia', keywords: ['Singapore', 'Dollar'] },

  // Global / International
  { code: 'USD', label: 'USD — US Dollar', locale: 'en-US', region: 'Global', keywords: ['United States', 'USA', 'America', 'Dollar'] },
  { code: 'GBP', label: 'GBP — British Pound', locale: 'en-GB', region: 'Global', keywords: ['United Kingdom', 'UK', 'Britain', 'London', 'Pound', 'Sterling'] },
  { code: 'EUR', label: 'EUR — Euro', locale: 'en-IE', region: 'Global', keywords: ['Europe', 'Eurozone', 'Germany', 'France', 'Ireland', 'Spain'] },
  { code: 'CAD', label: 'CAD — Canadian Dollar', locale: 'en-CA', region: 'Global', keywords: ['Canada', 'Toronto', 'Dollar'] },
  { code: 'AUD', label: 'AUD — Australian Dollar', locale: 'en-AU', region: 'Global', keywords: ['Australia', 'Sydney', 'Dollar'] },
] as const;

const CURRENCY_LOCALE_MAP = new Map<string, string>(
  SUPPORTED_CURRENCIES.map((c) => [c.code, c.locale]),
);

const CURRENCY_LABEL_MAP = new Map<string, string>(
  SUPPORTED_CURRENCIES.map((c) => [c.code, c.label]),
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
  return CURRENCY_LABEL_MAP.get(normalized) ?? normalized;
}

const TIMEZONE_CURRENCY_MAP: Record<string, string> = {
  // South Asia
  'Asia/Karachi': 'PKR',
  'Asia/Kolkata': 'INR',
  'Asia/Calcutta': 'INR',
  'Asia/Dhaka': 'BDT',
  'Asia/Colombo': 'LKR',
  'Asia/Kathmandu': 'NPR',
  'Asia/Katmandu': 'NPR',
  // Middle East
  'Asia/Dubai': 'AED',
  'Asia/Riyadh': 'SAR',
  'Asia/Qatar': 'QAR',
  'Asia/Kuwait': 'KWD',
  'Asia/Muscat': 'OMR',
  'Asia/Bahrain': 'BHD',
  // Africa
  'Africa/Nairobi': 'KES',
  'Africa/Lagos': 'NGN',
  'Africa/Accra': 'GHS',
  'Africa/Johannesburg': 'ZAR',
  'Africa/Cairo': 'EGP',
  // Southeast Asia
  'Asia/Manila': 'PHP',
  'Asia/Kuala_Lumpur': 'MYR',
  'Asia/Jakarta': 'IDR',
  'Asia/Makassar': 'IDR',
  'Asia/Jayapura': 'IDR',
  'Asia/Singapore': 'SGD',
  // Global
  'Europe/London': 'GBP',
  'Australia/Sydney': 'AUD',
  'Australia/Melbourne': 'AUD',
  'Australia/Brisbane': 'AUD',
  'Australia/Perth': 'AUD',
  'America/Toronto': 'CAD',
  'America/Vancouver': 'CAD',
  'America/Edmonton': 'CAD',
  'America/Winnipeg': 'CAD',
  'America/Halifax': 'CAD',
};

const REGION_CURRENCY_MAP: Record<string, string> = {
  PK: 'PKR',
  IN: 'INR',
  BD: 'BDT',
  LK: 'LKR',
  NP: 'NPR',
  AE: 'AED',
  SA: 'SAR',
  QA: 'QAR',
  KW: 'KWD',
  OM: 'OMR',
  BH: 'BHD',
  KE: 'KES',
  NG: 'NGN',
  GH: 'GHS',
  ZA: 'ZAR',
  EG: 'EGP',
  PH: 'PHP',
  MY: 'MYR',
  ID: 'IDR',
  SG: 'SGD',
  US: 'USD',
  GB: 'GBP',
  CA: 'CAD',
  AU: 'AUD',
  DE: 'EUR',
  FR: 'EUR',
  ES: 'EUR',
  IT: 'EUR',
  NL: 'EUR',
  IE: 'EUR',
};

const ADDRESS_PLACEHOLDER_MAP: Record<string, string> = {
  PKR: 'e.g. Blue Area, Islamabad',
  INR: 'e.g. MG Road, Bengaluru',
  BDT: 'e.g. Dhanmondi, Dhaka',
  LKR: 'e.g. Galle Road, Colombo',
  NPR: 'e.g. New Road, Kathmandu',
  AED: 'e.g. Al Rigga Road, Dubai',
  SAR: 'e.g. Olaya Street, Riyadh',
  QAR: 'e.g. Al Sadd Street, Doha',
  KWD: 'e.g. Salmiya, Kuwait City',
  OMR: 'e.g. Al Khuwair, Muscat',
  BHD: 'e.g. Diplomatic Area, Manama',
  KES: 'e.g. Westlands, Nairobi',
  NGN: 'e.g. Victoria Island, Lagos',
  GHS: 'e.g. Osu Oxford Street, Accra',
  ZAR: 'e.g. Sandton, Johannesburg',
  EGP: 'e.g. Maadi, Cairo',
  PHP: 'e.g. Ayala Avenue, Makati',
  MYR: 'e.g. Bukit Bintang, Kuala Lumpur',
  IDR: 'e.g. Kemang Raya, Jakarta',
  SGD: 'e.g. Orchard Road, Singapore',
  USD: 'e.g. 123 Main Street, Austin',
  GBP: 'e.g. 42 High Street, Manchester',
  EUR: 'e.g. Grafton Street, Dublin',
  CAD: 'e.g. Queen Street West, Toronto',
  AUD: 'e.g. George Street, Sydney',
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
      if (timeZone.startsWith('Europe/')) {
        return 'EUR';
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
