# my.cift

Cinematic Bitcoin gift reveal & 58mm thermal receipt printer — 100% static on GitHub Pages.

- **Shareable Gift Link**: Send `https://my-c15.github.io/my.cift/#a=<BTC_ADDRESS>&n=<NAME>&y=2027&t=newyear` to open a theme- & year-specific **Blender 3D + WebGL2 GLSL + Web Audio** cinematic reveal with live on-chain BTC balance, USD valuation, portfolio chart, and transaction history.
- **3D Sculpted Medallion, Genshin-Paced Cutscene & Symphonic Audio**: `assets/models/vault_medallion.glb` is generated reproducibly by `tools/build_medallion.py` (Blender 5.x) and rendered with vendored Three.js ESM + custom GLSL shaders (starry twilight sky, 3D sweeping comet tail, warp streaks, Astrolabe summoning circle, anime impact frame) + 7 studio-mastered CC0 orchestral audio stems (`assets/audio/*.mp3`). The reveal unfolds unhurriedly across 5 rarity tiers (`Spark` → `Aurelia` → `Crown` → `Sovereign` → `Celestial`) scaled by the wallet's most recent incoming transaction value.
- **Separated by Year AND Theme**: Every edition is isolated at `src/themes/<year>/<theme>.js` (`src/themes/2026/*.js` vs `src/themes/2027/*.js`) — palette, particles, unveil transition, copy, and matching 58mm monochrome receipt ornament. Updating `2027` or adding `2028/` never changes `2026` gifts.
- **Direct Web Print (58mm)**: Click **Print 58mm Receipt** straight from the browser (`@media print` with automatic single-page receipt height).
- **Save Wallet by Device**: Both givers (in Studio) and recipients (on the Gift Reveal page) can save public wallet addresses locally on their own device (`localStorage`, never uploaded) for 1-tap reload, cinematic open, link copy, or re-printing.
- **Privacy-first**: Gift parameters live in the URL `#hash` fragment (not sent to web servers), QR codes render locally as crisp vector SVG, and only **public** Bitcoin addresses are accepted.

## URL Format

```text
https://my-c15.github.io/my.cift/#a=<BITCOIN_ADDRESS>&n=<RECIPIENT_NAME>&y=2027&t=newyear&m=<OPTIONAL_MESSAGE>
```

| Parameter | Alias | Description |
| --- | --- | --- |
| `a` | `address` | Public Bitcoin address (`bc1...`, `1...`, `3...`) |
| `n` | `name` | Recipient / wallet display name |
| `y` | `year` | Edition year (`2026`, `2027`, `2028`, ...) |
| `t` | `theme` | Theme ID (`newyear`, `christmas`, `lunar`, `birthday`, `archival`; defaults to `newyear`) |
| `m` | `msg` | Optional short gift message |

## Theme Structure (`src/themes/<year>/<theme>.js`)

```text
src/themes/
  index.js          # Year catalog router, fallback builder, 58mm SVG ornaments
  helpers.js        # Year normalization & Roman numerals
  2026/
    index.js
    newyear.js      # Obsidian Platinum (iris / stars / ledger)
    christmas.js    # Midnight Evergreen Snow (snowfall / snow / snowflake)
    lunar.js        # Fire Horse · Imperial Vermilion (envelope / embers / lattice)
    birthday.js     # Midnight Champagne (burst / confetti / stars)
    archival.js     # Obsidian Platinum (iris / stars / ledger)
  2027/
    index.js
    newyear.js      # Obsidian & Molten Gold (split / gold-dust / crest)
    christmas.js    # Arctic Aurora & Ruby (snowfall / snow / snowflake)
    lunar.js        # Fire Goat · Royal Garnet (envelope / embers / lattice)
    birthday.js     # Velvet Rose Gold (burst / confetti / stars)
    archival.js     # Brushed Titanium & Bronze (iris / gold-dust / ledger)
```

## Updating a Theme or Adding a New Year

- **Update a specific theme for a year**: edit only `src/themes/<year>/<theme>.js` (e.g., `src/themes/2027/christmas.js`).
- **Add a new year (e.g., `2028`)**: copy `src/themes/2027/` → `src/themes/2028/`, customize each theme file, and register `'2028': themes2028` in `YEAR_CATALOGS` inside `src/themes/index.js`.
- **Add a brand-new theme**: add `<new-id>.js` in the year folder(s), export it from `<year>/index.js`, and append `<new-id>` to `THEME_ORDER` in `src/themes/index.js`.

## Local Preview & Tests

```bash
node --test tests/bitcoin.test.mjs
python3 -m http.server 8080
# Rebuild 3D medallion GLB in Blender (optional):
blender --background --python tools/build_medallion.py -- assets/models/vault_medallion.glb
```
