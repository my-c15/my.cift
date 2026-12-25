const ROMAN_TABLE = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
  [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

export const DEFAULT_YEAR = '2027';
export const DEFAULT_THEME_ID = 'newyear';

export function toRoman(num) {
  let n = Math.max(1, Math.min(3999, Math.floor(Number(num) || 2027)));
  let out = '';
  for (const [val, sym] of ROMAN_TABLE) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function normalizeYear(rawYear) {
  const cleaned = String(rawYear ?? '').trim();
  if (/^(20\d{2}|21\d{2})$/.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_YEAR;
}
