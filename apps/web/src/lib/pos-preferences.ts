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

export function getPosPreferences(): PosPreferences {
  if (typeof window === 'undefined') return DEFAULT_POS_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_POS_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<PosPreferences>;
    return {
      paperWidth: parsed.paperWidth === '58mm' ? '58mm' : '80mm',
      defaultPrintFormat: parsed.defaultPrintFormat === 'a4' ? 'a4' : 'thermal',
      autoPrintAfterSale: Boolean(parsed.autoPrintAfterSale),
    };
  } catch {
    return DEFAULT_POS_PREFERENCES;
  }
}

export function savePosPreferences(next: Partial<PosPreferences>): PosPreferences {
  const merged: PosPreferences = {
    ...getPosPreferences(),
    ...next,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      /* Storage may be restricted in private browsing */
    }
  }
  return merged;
}
