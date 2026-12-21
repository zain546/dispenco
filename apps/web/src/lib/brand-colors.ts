export const DEFAULT_BRAND_PRIMARY_RGB: readonly [number, number, number] = [0, 116, 146];
export const DEFAULT_BRAND_PRIMARY_HEX = '#007492';

/**
 * Resolves the active Dispenco primary brand color from the `--primary-rgb` CSS token
 * (defined in `globals.css`) so generated PDFs and printable invoices always match the app theme.
 */
export function resolveBrandPrimaryRgb(): [number, number, number] {
  if (typeof window !== 'undefined') {
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue('--primary-rgb')
      .trim();
    const parts = raw.split(',').map((part) => Number(part.trim()));
    if (
      parts.length === 3 &&
      parts.every((n) => Number.isFinite(n) && n >= 0 && n <= 255)
    ) {
      return [parts[0], parts[1], parts[2]];
    }
  }
  return [
    DEFAULT_BRAND_PRIMARY_RGB[0],
    DEFAULT_BRAND_PRIMARY_RGB[1],
    DEFAULT_BRAND_PRIMARY_RGB[2],
  ];
}

export function resolveBrandPrimaryHex(): string {
  const [r, g, b] = resolveBrandPrimaryRgb();
  const toHex = (value: number) => Math.round(value).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
