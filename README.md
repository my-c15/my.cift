# my.cift

Cinematic Bitcoin gift reveal & 58mm thermal receipt printer — 100% static on GitHub Pages.

- **Shareable Gift Link**: Send `https://my-c15.github.io/my.cift/#a=<BTC_ADDRESS>&n=<NAME>&y=2027` to open a year-themed cinematic reveal with live on-chain BTC balance, USD valuation, portfolio chart, and transaction history.
- **Direct Web Print (58mm)**: Click **Print 58mm Receipt** straight from the browser (`@media print` with automatic single-page receipt height).
- **Privacy-first**: Gift parameters live in the URL `#hash` fragment (not sent to web servers), QR codes render locally as crisp vector SVG, and only **public** Bitcoin addresses are accepted.

## URL Format

```text
https://my-c15.github.io/my.cift/#a=<BITCOIN_ADDRESS>&n=<RECIPIENT_NAME>&y=2027&m=<OPTIONAL_MESSAGE>
```

| Parameter | Alias | Description |
| --- | --- | --- |
| `a` | `address` | Public Bitcoin address (`bc1...`, `1...`, `3...`) |
| `n` | `name` | Recipient / wallet display name |
| `y` | `year` | Edition year (e.g. `2027`, `2026`) |
| `m` | `msg` | Optional short gift message |

## Adding a New Year Theme

Add a new entry under `YEAR_THEMES` in `src/themes.js` (palette, edition label, tagline, print heading). Any future 4-digit year not explicitly listed automatically falls back to the Obsidian & Gold base with that year's heading and Roman numeral edition.

## Local Preview & Tests

```bash
node --test tests/bitcoin.test.mjs
python3 -m http.server 8080
```
