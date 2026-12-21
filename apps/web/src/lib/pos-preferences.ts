export type ThermalPaperWidthPref = '80mm' | '58mm';
export type DefaultPrintFormatPref = 'thermal' | 'a4';

export interface PosPreferences {
  paperWidth: ThermalPaperWidthPref;
  defaultPrintFormat: DefaultPrintFormatPref;
  autoPrintAfterSale: boolean;
}

const STORAGE_KEY = 'dispenco_pos_preferences';

export const DEFAULT_POS_PREFERENCES: PosPreferences = {
  paperWidth: '80mm',
  defaultPrintFormat: 'thermal',
  autoPrintAfterSale: false,
};

// Session in-memory fallback when browser storage is restricted (e.g. strict private browsing)
let inMemoryFallback: PosPreferences | null = null;

export function getPosPreferences(): PosPreferences {
  if (typeof window === 'undefined') return DEFAULT_POS_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return inMemoryFallback ?? DEFAULT_POS_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<PosPreferences>;
    return {
      paperWidth: parsed.paperWidth === '58mm' ? '58mm' : '80mm',
      defaultPrintFormat: parsed.defaultPrintFormat === 'a4' ? 'a4' : 'thermal',
      autoPrintAfterSale: Boolean(parsed.autoPrintAfterSale),
    };
  } catch {
    return inMemoryFallback ?? DEFAULT_POS_PREFERENCES;
  }
}

export function savePosPreferences(next: Partial<PosPreferences>): PosPreferences {
  const merged: PosPreferences = {
    ...getPosPreferences(),
    ...next,
  };
  inMemoryFallback = merged;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      /* In-memory session fallback remains active when storage writes are blocked */
    }
  }
  return merged;
}
