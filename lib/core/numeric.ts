/**
 * Numeric fields are plain text inputs with a numeric keyboard
 * (type="text" inputMode="decimal"), NOT type="number".
 * type="number" blocks typing in some browsers/keyboards, rejects
 * commas (1,000) and Urdu/Arabic digits, and shows spinner arrows
 * that make clients think quantity can only be clicked up/down.
 * These helpers keep typing free and parse the value on save.
 */

/** Urdu/Arabic-Indic digits (۰۱۲۳۴۵۶۷۸۹ / ٠١٢٣٤٥٦٧٨٩) -> 0-9, keep only digits, one dot, commas. */
export function normalizeNumericInput(raw: string): string {
  const english = raw.replace(/[۰-۹٠-٩]/g, (d) => {
    const code = d.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
  let out = '';
  let dotSeen = false;
  for (const ch of english) {
    if (ch >= '0' && ch <= '9') out += ch;
    else if (ch === ',') out += ch;
    else if (ch === '.' && !dotSeen) { out += ch; dotSeen = true; }
  }
  return out;
}

/** Parse a typed numeric string ("1,000", "2.5", "") to a number; NaN-safe 0. */
export function parseNumeric(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const n = Number(normalizeNumericInput(String(raw ?? '')).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}
