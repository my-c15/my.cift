const ROMAN_TABLE = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
  [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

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

export const DEFAULT_YEAR = '2027';

export const YEAR_THEMES = {
  '2027': {
    year: '2027',
    name: 'Obsidian & Molten Gold',
    editionLabel: 'NEW YEAR EDITION · MMXXVII',
    printHeadingLines: ['HAPPY NEW YEAR', '2027'],
    cinematicHeadline: 'HAPPY NEW YEAR',
    cinematicYear: '2027',
    cinematicTagline: 'A TIMELESS STORE OF VALUE',
    sealLabel: 'UNSEAL GIFT',
    signature: 'GRAPH.MYC',
    palette: {
      bg: '#060608',
      bgElevated: '#0e0d12',
      surface: 'rgba(17, 15, 20, 0.88)',
      surfaceBorder: 'rgba(216, 180, 84, 0.28)',
      accent: '#d8b454',
      accentBright: '#fae39c',
      accentDim: '#7a5f22',
      text: '#f5f1e8',
      textMuted: '#a69d8c',
      particleRgb: '242, 206, 114',
      beamRgb: '216, 180, 84',
    },
  },
  '2026': {
    year: '2026',
    name: 'Obsidian & Platinum',
    editionLabel: 'NEW YEAR EDITION · MMXXVI',
    printHeadingLines: ['HAPPY NEW YEAR', '2026'],
    cinematicHeadline: 'HAPPY NEW YEAR',
    cinematicYear: '2026',
    cinematicTagline: 'FOUNDATION OF VALUE',
    sealLabel: 'UNSEAL GIFT',
    signature: 'GRAPH.MYC',
    palette: {
      bg: '#050608',
      bgElevated: '#0d1016',
      surface: 'rgba(15, 18, 25, 0.88)',
      surfaceBorder: 'rgba(212, 220, 232, 0.26)',
      accent: '#cfd6e2',
      accentBright: '#ffffff',
      accentDim: '#646e80',
      text: '#f3f5f9',
      textMuted: '#99a3b5',
      particleRgb: '220, 228, 242',
      beamRgb: '207, 214, 226',
    },
  },
};

export function normalizeYear(rawYear) {
  const cleaned = String(rawYear ?? '').trim();
  if (/^(20\d{2}|21\d{2})$/.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_YEAR;
}

export function getYearTheme(rawYear) {
  const year = normalizeYear(rawYear);
  if (YEAR_THEMES[year]) {
    return YEAR_THEMES[year];
  }
  const base = YEAR_THEMES[DEFAULT_YEAR];
  return {
    ...base,
    year,
    editionLabel: `NEW YEAR EDITION · ${toRoman(Number(year))}`,
    printHeadingLines: ['HAPPY NEW YEAR', year],
    cinematicYear: year,
  };
}

export function applyThemeToDocument(theme) {
  const root = document.documentElement;
  root.dataset.year = theme.year;
  const p = theme.palette;
  root.style.setProperty('--bg', p.bg);
  root.style.setProperty('--bg-elevated', p.bgElevated);
  root.style.setProperty('--surface', p.surface);
  root.style.setProperty('--surface-border', p.surfaceBorder);
  root.style.setProperty('--accent', p.accent);
  root.style.setProperty('--accent-bright', p.accentBright);
  root.style.setProperty('--accent-dim', p.accentDim);
  root.style.setProperty('--text', p.text);
  root.style.setProperty('--text-muted', p.textMuted);
  root.style.setProperty('--beam-rgb', p.beamRgb);
}
