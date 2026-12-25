import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

import {
  buildGiftUrl,
  buildReceiptModel,
  computeAddressHistory,
  findPriceAt,
  generateChartSvg,
  parseGiftParams,
  validateBitcoinAddress,
} from '../src/bitcoin.js';
import { AUDIO_STEMS, CinemaAudio } from '../src/cinema/audio.js';
import {
  COMET_TAIL_FRAGMENT,
  COMET_TAIL_VERTEX,
  PARTICLE_FRAGMENT,
  PARTICLE_VERTEX,
  VOLUMETRIC_FRAGMENT,
  VOLUMETRIC_VERTEX,
  WARP_STREAK_FRAGMENT,
  WARP_STREAK_VERTEX,
} from '../src/cinema/shaders.js';
import { resolveGiftTier, TIER_LEVELS } from '../src/cinema/tiers.js';
import { renderQrSvg } from '../src/qr.js';
import {
  formatShortAddress,
  isWalletSavedOnDevice,
  loadSavedWallets,
  removeWalletFromDevice,
  saveWalletToDevice,
  STORAGE_KEY,
} from '../src/storage.js';
import {
  listThemesForYear,
  renderPrintOrnamentSvg,
  resolveTheme,
  THEME_ORDER,
  toRoman,
} from '../src/themes/index.js';

const require = createRequire(import.meta.url);
const qrcodeVendor = require('../src/vendor/qrcode.js');

test('validateBitcoinAddress accepts public addresses and blocks private keys / seeds', () => {
  assert.equal(validateBitcoinAddress('3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5').valid, true);
  assert.equal(validateBitcoinAddress('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa').valid, true);
  assert.equal(validateBitcoinAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4').valid, true);
  assert.equal(validateBitcoinAddress('BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4').address, 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4');

  assert.equal(validateBitcoinAddress('bc1Qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4').valid, false);
  const wif = validateBitcoinAddress('5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ');
  assert.equal(wif.valid, false);
  assert.match(wif.error, /Private Key/i);
  const seed = validateBitcoinAddress('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
  assert.equal(seed.valid, false);
  assert.match(seed.error, /Seed Phrase/i);
});

test('buildGiftUrl and parseGiftParams round-trip Thai names, messages, theme, and year', () => {
  const url = buildGiftUrl('https://my-c15.github.io/my.cift/', {
    address: '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5',
    name: 'ของขวัญคุณแม่',
    year: '2026',
    theme: 'christmas',
    message: 'สุขสันต์วันคริสต์มาส 2026',
  });
  assert.ok(url.startsWith('https://my-c15.github.io/my.cift/#'));
  const hash = '#' + url.split('#')[1];
  const parsed = parseGiftParams(hash, '');
  assert.equal(parsed.hasGift, true);
  assert.equal(parsed.address, '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5');
  assert.equal(parsed.name, 'ของขวัญคุณแม่');
  assert.equal(parsed.year, '2026');
  assert.equal(parsed.theme, 'christmas');
  assert.equal(parsed.message, 'สุขสันต์วันคริสต์มาส 2026');

  // Legacy links without t= stay backward compatible and default to newyear
  const legacy = parseGiftParams('#a=3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5&n=Satoshi&y=2026', '');
  assert.equal(legacy.theme, 'newyear');
  assert.equal(legacy.year, '2026');

  // Query parameter fallback works too
  const qParsed = parseGiftParams('', '?address=3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5&name=Satoshi&year=2027&theme=lunar');
  assert.equal(qParsed.theme, 'lunar');
  assert.equal(qParsed.year, '2027');
});

test('computeAddressHistory anchors to exact on-chain balance when history is truncated', () => {
  const addr = '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5';
  const txs = [
    {
      txid: 'tx2',
      status: { block_time: 1_750_000_000, confirmed: true },
      vin: [],
      vout: [{ scriptpubkey_address: addr, value: 50_000 }],
    },
    {
      txid: 'tx1',
      status: { block_time: 1_700_000_000, confirmed: true },
      vin: [],
      vout: [{ scriptpubkey_address: addr, value: 100_000 }],
    },
  ];
  const history = computeAddressHistory(addr, txs, 350_000);
  assert.equal(history.length, 2);
  assert.equal(history[0].txid, 'tx1');
  assert.equal(history[0].balanceSats, 300_000);
  assert.equal(history[1].balanceSats, 350_000);
});

test('buildReceiptModel and generateChartSvg produce valid screen and print SVGs', () => {
  const nowSec = 1_798_156_800;
  const prices = [
    [1_704_067_200, 42_000],
    [1_735_689_600, 94_000],
    [1_767_225_600, 88_000],
    [nowSec, 50_000],
  ];
  assert.equal(findPriceAt(prices, 1_740_000_000, 50_000), 94_000);

  const model = buildReceiptModel({
    address: '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5',
    name: 'Test Vault',
    year: '2027',
    currentPrice: 50_000,
    history: [
      { txid: 't1', confirmed: true, timestamp: 1_735_689_600, deltaSats: 100_000_000, balanceSats: 100_000_000 },
    ],
    exactBalanceSats: 100_000_000,
    priceHistory: prices,
    nowSec,
  });

  assert.equal(model.totalBalanceBtcFormatted, '1.00000000');
  assert.equal(model.totalUsdFormatted, '$50,000.00');
  const screenSvg = generateChartSvg(model.chartPoints, { variant: 'screen' });
  const printSvg = generateChartSvg(model.chartPoints, { variant: 'print' });
  assert.match(screenSvg, /<svg[^>]+class="screen-chart-svg"/);
  assert.match(printSvg, /stroke="#000"/);
  assert.equal(screenSvg.includes('NaN'), false);
  assert.equal(printSvg.includes('NaN'), false);
});

test('every theme has distinct 2026 vs 2027 editions and valid fallback for future years', () => {
  const list2026 = listThemesForYear('2026');
  const list2027 = listThemesForYear('2027');
  assert.equal(list2026.length, THEME_ORDER.length);
  assert.equal(list2027.length, THEME_ORDER.length);

  for (const id of THEME_ORDER) {
    const t26 = resolveTheme(id, '2026');
    const t27 = resolveTheme(id, '2027');
    assert.equal(t26.year, '2026');
    assert.equal(t27.year, '2027');
    assert.notEqual(t26.editionName, t27.editionName, `${id} should differ between 2026 and 2027`);
    assert.notEqual(t26.palette.accent, t27.palette.accent, `${id} accent color should differ between 2026 and 2027`);
    assert.notEqual(t26.cinematicTagline, t27.cinematicTagline, `${id} tagline should differ between 2026 and 2027`);
    assert.ok(renderPrintOrnamentSvg(t26.printOrnament, 'top').includes('<svg'));
    assert.ok(renderPrintOrnamentSvg(t27.printOrnament, 'bottom').includes('<svg'));
  }

  // New Year 2026 vs 2027 also differ in unveil animation, particles, and receipt ornament
  const ny26 = resolveTheme('newyear', '2026');
  const ny27 = resolveTheme('newyear', '2027');
  assert.notEqual(ny26.unveilStyle, ny27.unveilStyle);
  assert.notEqual(ny26.particleStyle, ny27.particleStyle);
  assert.notEqual(ny26.printOrnament, ny27.printOrnament);

  // Future year fallback (e.g. 2029) works seamlessly
  const ny29 = resolveTheme('newyear', '2029');
  assert.equal(ny29.year, '2029');
  assert.equal(ny29.editionLabel, 'NEW YEAR EDITION · MMXXIX');
  assert.deepEqual(ny29.printHeadingLines, ['HAPPY NEW YEAR', '2029']);
  assert.equal(toRoman(2027), 'MMXXVII');
});

test('renderQrSvg outputs crisp vector SVG for long UTF-8 gift URLs with theme & year', () => {
  const url = buildGiftUrl('https://my-c15.github.io/my.cift/', {
    address: '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5',
    name: 'ของขวัญปีใหม่',
    year: '2027',
    theme: 'lunar',
  });
  const svg = renderQrSvg(url, { qrcodeFn: qrcodeVendor });
  assert.match(svg, /^<svg[^>]+shape-rendering="crispEdges"/);
  assert.match(svg, /<path d="M/);
  assert.ok(svg.length > 500);
});

test('per-device wallet storage saves, upserts, removes, rejects private keys, and handles broken storage', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  assert.deepEqual(loadSavedWallets(mockStorage), []);
  assert.equal(formatShortAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'), 'bc1qw508…v8f3t4');

  // Rejects WIF private key
  const bad = saveWalletToDevice({ address: '5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ', name: 'Leak' }, mockStorage);
  assert.equal(bad.ok, false);
  assert.equal(loadSavedWallets(mockStorage).length, 0);

  // Saves valid public addresses
  const r1 = saveWalletToDevice({
    address: '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5',
    name: 'Mom Gift',
    year: '2026',
    theme: 'christmas',
    message: 'Merry Xmas',
    savedAt: 1000,
  }, mockStorage);
  assert.equal(r1.ok, true);
  assert.equal(isWalletSavedOnDevice('3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5', mockStorage), true);

  const r2 = saveWalletToDevice({
    address: 'BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4',
    name: 'Dad Vault',
    year: '2027',
    theme: 'lunar',
    savedAt: 2000,
  }, mockStorage);
  assert.equal(r2.ok, true);
  assert.equal(loadSavedWallets(mockStorage).length, 2);

  // Re-saving same address upserts cleanly without duplicates
  saveWalletToDevice({
    address: '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5',
    name: 'Mom Gift Updated',
    year: '2027',
    theme: 'newyear',
    savedAt: 3000,
  }, mockStorage);
  const all = loadSavedWallets(mockStorage);
  assert.equal(all.length, 2);
  assert.equal(all[0].name, 'Mom Gift Updated');
  assert.equal(all[0].theme, 'newyear');

  // Remove works cleanly
  removeWalletFromDevice('3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5', mockStorage);
  assert.equal(isWalletSavedOnDevice('3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5', mockStorage), false);
  assert.equal(loadSavedWallets(mockStorage).length, 1);

  // Corrupted JSON and throwing storage degrade safely
  mockStorage.setItem(STORAGE_KEY, '{not-json');
  assert.deepEqual(loadSavedWallets(mockStorage), []);

  const brokenStorage = {
    getItem: () => null,
    setItem: () => { throw new Error('QuotaExceededError'); },
  };
  const fail = saveWalletToDevice({ address: '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5', name: 'X' }, brokenStorage);
  assert.equal(fail.ok, false);
});

test('3D Blender medallion GLB, GLSL shaders, and Web Audio engine are intact and safe headless', () => {
  const glbPath = new URL('../assets/models/vault_medallion.glb', import.meta.url);
  const buf = fs.readFileSync(glbPath);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF');
  const ascii = buf.toString('latin1');
  assert.ok(ascii.includes('CoinCore'));
  assert.ok(ascii.includes('BtcEmblem'));
  assert.ok(ascii.includes('VaultShard_7'));

  assert.match(VOLUMETRIC_VERTEX, /gl_Position/);
  assert.match(VOLUMETRIC_FRAGMENT, /voronoiEdge/);
  assert.match(VOLUMETRIC_FRAGMENT, /uArmWave/);
  assert.match(VOLUMETRIC_FRAGMENT, /uStagePulse/);
  assert.match(VOLUMETRIC_FRAGMENT, /astrolabePattern/);
  assert.match(VOLUMETRIC_FRAGMENT, /uAnamorphic/);
  assert.match(VOLUMETRIC_FRAGMENT, /uPillar/);
  assert.match(VOLUMETRIC_FRAGMENT, /uImpactFrame/);
  assert.match(VOLUMETRIC_FRAGMENT, /uShock3/);
  assert.match(VOLUMETRIC_FRAGMENT, /uRupture/);
  assert.match(COMET_TAIL_VERTEX, /aProgress/);
  assert.match(COMET_TAIL_FRAGMENT, /uTailAlpha/);
  assert.match(WARP_STREAK_VERTEX, /uWarpSpeed/);
  assert.match(WARP_STREAK_FRAGMENT, /uPrismatic/);
  assert.match(PARTICLE_VERTEX, /aTierGate/);
  assert.match(PARTICLE_VERTEX, /uCenter3D/);
  assert.match(PARTICLE_FRAGMENT, /gl_FragColor/);

  // Verify all 7 mastered CC0 orchestral audio stems exist on disk
  for (const relUrl of Object.values(AUDIO_STEMS)) {
    const cleanRel = relUrl.split('?')[0].replace(/^\.\//, '../');
    const stat = fs.statSync(new URL(cleanRel, import.meta.url));
    assert.ok(stat.size > 10_000, `Audio stem ${relUrl} should be >10KB`);
  }

  const audio = new CinemaAudio();
  assert.equal(audio.isMuted(), false);
  audio.setMuted(true);
  assert.equal(audio.isMuted(), true);
  // Safe no-op without browser AudioContext
  audio.playArmChime();
  audio.playOpenCinema('newyear', resolveGiftTier(null));
  audio.stopAll();
});

test('resolveGiftTier scales cumulatively across all 5 tiers from the latest incoming transaction', () => {
  // Empty / unfunded wallet -> Tier 1 Spark
  const empty = resolveGiftTier({ currentPrice: 90_000, recentActivity: [] });
  assert.equal(empty.level, 1);
  assert.equal(empty.id, 'spark');
  assert.equal(empty.stages.length, 1);
  assert.equal(empty.hasRecentTx, false);

  // Uses latest positive incoming tx (ignores newer outgoing withdrawal) and values at live spot
  const t2 = resolveGiftTier({
    currentPrice: 100_000,
    recentActivity: [
      { amountBtc: -0.5, valueUsd: 50_000, isPositive: false },
      { amountBtc: 0.001, valueUsd: 80, isPositive: true }, // $100 at spot -> Tier 2 Aurelia
    ],
  });
  assert.equal(t2.level, 2);
  assert.equal(t2.id, 'aurelia');
  assert.equal(t2.stages.length, 2);
  assert.equal(t2.recentTxUsd, 100);

  const t3 = resolveGiftTier({
    currentPrice: 100_000,
    recentActivity: [{ amountBtc: 0.004, valueUsd: 350, isPositive: true }], // $400 -> Tier 3 Crown
  });
  assert.equal(t3.level, 3);
  assert.equal(t3.shockwaves, 2);
  assert.equal(t3.stages.length, 3);

  const t4 = resolveGiftTier({
    currentPrice: 100_000,
    recentActivity: [{ amountBtc: 0.02, valueUsd: 1800, isPositive: true }], // $2,000 -> Tier 4 Sovereign
  });
  assert.equal(t4.level, 4);
  assert.equal(t4.shockwaves, 3);
  assert.ok(t4.singularityBeat > 0);

  const t5 = resolveGiftTier({
    currentPrice: 100_000,
    recentActivity: [{ amountBtc: 0.1, valueUsd: 9500, isPositive: true }], // $10,000 -> Tier 5 Celestial
  });
  assert.equal(t5.level, 5);
  assert.equal(t5.id, 'celestial');
  assert.equal(t5.stages.length, 5);
  assert.equal(t5.particleRatio, 1.0);
  assert.ok(t5.singularityBeat > t4.singularityBeat);

  // Strictly escalating slow Genshin-style buildup duration, power, warp speed, and distinct rarity colors
  const colors = new Set(TIER_LEVELS.map((t) => t.colorPrimary));
  assert.equal(colors.size, 5);
  assert.ok(TIER_LEVELS[0].buildDuration >= 3.0);
  assert.ok(TIER_LEVELS[4].buildDuration >= 7.5);
  for (let i = 1; i < TIER_LEVELS.length; i++) {
    assert.ok(TIER_LEVELS[i].buildDuration > TIER_LEVELS[i - 1].buildDuration);
    assert.ok(TIER_LEVELS[i].power > TIER_LEVELS[i - 1].power);
    assert.ok(TIER_LEVELS[i].warpSpeed > TIER_LEVELS[i - 1].warpSpeed);
    assert.ok(TIER_LEVELS[i].particleRatio > TIER_LEVELS[i - 1].particleRatio);
  }
});
