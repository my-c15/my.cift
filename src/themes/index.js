import themes2026 from './2026/index.js';
import themes2027 from './2027/index.js';
import { DEFAULT_THEME_ID, DEFAULT_YEAR, normalizeYear, toRoman } from './helpers.js';

export { DEFAULT_THEME_ID, DEFAULT_YEAR, normalizeYear, toRoman };

/**
 * Yearly theme catalogs: each year folder (`src/themes/<year>/<theme>.js`) is
 * frozen & independent so updating 2027 or adding 2028 never alters older gifts.
 */
export const YEAR_CATALOGS = {
  '2026': themes2026,
  '2027': themes2027,
};

export const THEME_ORDER = ['newyear', 'christmas', 'lunar', 'birthday', 'archival'];

export function normalizeThemeId(rawTheme) {
  const cleaned = String(rawTheme ?? '').trim().toLowerCase();
  return THEME_ORDER.includes(cleaned) ? cleaned : DEFAULT_THEME_ID;
}

function buildFallbackTheme(baseTheme, year) {
  return {
    ...baseTheme,
    year,
    editionName: `${baseTheme.editionName} (${year})`,
    editionLabel: `${baseTheme.themeName.toUpperCase()} EDITION · ${toRoman(year)}`,
    cinematicYear: year,
    printHeadingLines: [baseTheme.cinematicHeadline, year],
    palette: { ...baseTheme.palette },
  };
}

export function resolveTheme(rawTheme, rawYear) {
  const id = normalizeThemeId(rawTheme);
  const year = normalizeYear(rawYear);
  const exactYear = YEAR_CATALOGS[year];
  if (exactYear && exactYear[id]) {
    return exactYear[id];
  }
  const latestCatalog = YEAR_CATALOGS[DEFAULT_YEAR];
  const base = latestCatalog[id] || latestCatalog[DEFAULT_THEME_ID];
  return buildFallbackTheme(base, year);
}

export function listThemesForYear(rawYear) {
  const year = normalizeYear(rawYear);
  return THEME_ORDER.map((id) => resolveTheme(id, year));
}

/**
 * Crisp black-and-white vector divider/frame ornament for 58mm thermal printing.
 */
export function renderPrintOrnamentSvg(ornamentKind = 'crest', position = 'top') {
  const flip = position === 'bottom' ? ' transform="scale(1,-1)" transform-origin="110 10"' : '';
  switch (ornamentKind) {
    case 'snowflake':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 20" class="receipt-ornament-svg" aria-hidden="true">
        <line x1="0" y1="10" x2="82" y2="10" stroke="#000" stroke-width="1.8" stroke-dasharray="4,3"/>
        <line x1="138" y1="10" x2="220" y2="10" stroke="#000" stroke-width="1.8" stroke-dasharray="4,3"/>
        <g stroke="#000" stroke-width="1.8" stroke-linecap="round">
          <line x1="110" y1="2" x2="110" y2="18"/>
          <line x1="102" y1="10" x2="118" y2="10"/>
          <line x1="104.5" y1="4.5" x2="115.5" y2="15.5"/>
          <line x1="115.5" y1="4.5" x2="104.5" y2="15.5"/>
        </g>
        <circle cx="92" cy="10" r="2" fill="#000"/>
        <circle cx="128" cy="10" r="2" fill="#000"/>
      </svg>`;
    case 'lattice':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 20" class="receipt-ornament-svg" aria-hidden="true">
        <g${flip} fill="none" stroke="#000" stroke-width="2">
          <path d="M2,16 L2,4 L18,4 L18,12 L10,12 L10,8"/>
          <path d="M218,16 L218,4 L202,4 L202,12 L210,12 L210,8"/>
          <line x1="24" y1="10" x2="94" y2="10" stroke-width="2.2"/>
          <line x1="126" y1="10" x2="196" y2="10" stroke-width="2.2"/>
          <rect x="103" y="3" width="14" height="14" transform="rotate(45 110 10)" stroke-width="2"/>
          <circle cx="110" cy="10" r="2.2" fill="#000"/>
        </g>
      </svg>`;
    case 'stars':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 20" class="receipt-ornament-svg" aria-hidden="true">
        <line x1="0" y1="10" x2="72" y2="10" stroke="#000" stroke-width="2"/>
        <line x1="148" y1="10" x2="220" y2="10" stroke="#000" stroke-width="2"/>
        <polygon points="86,4 88,8.5 92.5,10 88,11.5 86,16 84,11.5 79.5,10 84,8.5" fill="#000"/>
        <polygon points="110,1 113,7.5 119.5,10 113,12.5 110,19 107,12.5 100.5,10 107,7.5" fill="#000"/>
        <polygon points="134,4 136,8.5 140.5,10 136,11.5 134,16 132,11.5 127.5,10 132,8.5" fill="#000"/>
      </svg>`;
    case 'ledger':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 14" class="receipt-ornament-svg" aria-hidden="true">
        <line x1="0" y1="4" x2="220" y2="4" stroke="#000" stroke-width="2.6"/>
        <line x1="0" y1="10" x2="220" y2="10" stroke="#000" stroke-width="1"/>
        <rect x="102" y="1" width="16" height="12" fill="#fff"/>
        <polygon points="110,2 116,7 110,12 104,7" fill="#000"/>
      </svg>`;
    case 'crest':
    default:
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 16" class="receipt-ornament-svg" aria-hidden="true">
        <g${flip}>
          <line x1="0" y1="8" x2="88" y2="8" stroke="#000" stroke-width="3"/>
          <line x1="132" y1="8" x2="220" y2="8" stroke="#000" stroke-width="3"/>
          <polygon points="110,2 117,8 110,14 103,8" fill="#000"/>
          <circle cx="96" cy="8" r="2" fill="#000"/>
          <circle cx="124" cy="8" r="2" fill="#000"/>
        </g>
      </svg>`;
  }
}

export function applyThemeToDocument(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.dataset.year = theme.year;
  root.dataset.unveil = theme.unveilStyle;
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
