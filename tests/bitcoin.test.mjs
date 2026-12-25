import assert from 'node:assert/strict';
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
import { renderQrSvg } from '../src/qr.js';
import { getYearTheme, toRoman } from '../src/themes.js';

const require = createRequire(import.meta.url);
const qrcodeVendor = require('../src/vendor/qrcode.js');

test('validateBitcoinAddress accepts public addresses and blocks private keys / seeds', () => {
  assert.equal(validateBitcoinAddress('3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5').valid, true);
  assert.equal(validateBitcoinAddress('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa').valid, true);
  assert.equal(validateBitcoinAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4').valid, true);
  assert.equal(validateBitcoinAddress('BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4').address, 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4');

  // Mixed-case bech32 rejected
  assert.equal(validateBitcoinAddress('bc1Qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4').valid, false);
  // WIF private key rejected with safety message
  const wif = validateBitcoinAddress('5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ');
  assert.equal(wif.valid, false);
  assert.match(wif.error, /Private Key/i);
  // 12-word seed phrase rejected
  const seed = validateBitcoinAddress('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
  assert.equal(seed.valid, false);
  assert.match(seed.error, /Seed Phrase/i);
});

test('buildGiftUrl and parseGiftParams round-trip Thai names, messages, and year', () => {
  const url = buildGiftUrl('https://my-c15.github.io/my.cift/', {
    address: '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5',
    name: 'ของขวัญคุณแม่',
    year: '2027',
    message: 'สวัสดีปีใหม่ 2027',
  });
  assert.ok(url.startsWith('https://my-c15.github.io/my.cift/#'));
  const hash = '#' + url.split('#')[1];
  const parsed = parseGiftParams(hash, '');
  assert.equal(parsed.hasGift, true);
  assert.equal(parsed.address, '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5');
  assert.equal(parsed.name, 'ของขวัญคุณแม่');
  assert.equal(parsed.year, '2027');
  assert.equal(parsed.message, 'สวัสดีปีใหม่ 2027');

  // Legacy query parameter fallback works too
  const qParsed = parseGiftParams('', '?address=3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5&name=Satoshi&year=2026');
  assert.equal(qParsed.hasGift, true);
  assert.equal(qParsed.name, 'Satoshi');
  assert.equal(qParsed.year, '2026');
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
  // Suppose older txs outside the 50-tx window left 200,000 sats beforehand -> exact balance = 350,000
  const history = computeAddressHistory(addr, txs, 350_000);
  assert.equal(history.length, 2);
  assert.equal(history[0].txid, 'tx1');
  assert.equal(history[0].balanceSats, 300_000);
  assert.equal(history[1].balanceSats, 350_000);
});

test('buildReceiptModel and generateChartSvg produce valid screen and print SVGs', () => {
  const nowSec = 1_798_156_800; // Dec 25, 2026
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
  assert.equal(model.recentActivity.length, 1);
  assert.equal(model.recentActivity[0].valueUsdFormatted, '$94000.00');

  const screenSvg = generateChartSvg(model.chartPoints, { variant: 'screen' });
  const printSvg = generateChartSvg(model.chartPoints, { variant: 'print' });
  assert.match(screenSvg, /<svg[^>]+class="screen-chart-svg"/);
  assert.match(printSvg, /stroke="#000"/);
  assert.equal(screenSvg.includes('NaN'), false);
  assert.equal(printSvg.includes('NaN'), false);

  // Brand-new empty wallet still builds valid SVG without NaN
  const emptyModel = buildReceiptModel({
    address: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
    name: 'Fresh Gift',
    year: '2027',
    currentPrice: 50_000,
    history: [],
    exactBalanceSats: 0,
    priceHistory: [],
    nowSec,
  });
  const emptySvg = generateChartSvg(emptyModel.chartPoints, { variant: 'print' });
  assert.ok(emptySvg.includes('<svg'));
  assert.equal(emptySvg.includes('NaN'), false);
});

test('getYearTheme supports 2027, 2026, and future years dynamically', () => {
  assert.equal(getYearTheme('2027').editionLabel, 'NEW YEAR EDITION · MMXXVII');
  assert.equal(getYearTheme('2026').name, 'Obsidian & Platinum');
  const t2029 = getYearTheme('2029');
  assert.equal(t2029.year, '2029');
  assert.equal(t2029.editionLabel, 'NEW YEAR EDITION · MMXXIX');
  assert.deepEqual(t2029.printHeadingLines, ['HAPPY NEW YEAR', '2029']);
  assert.equal(toRoman(2027), 'MMXXVII');
});

test('renderQrSvg outputs crisp vector SVG for long UTF-8 gift URLs', () => {
  const url = buildGiftUrl('https://my-c15.github.io/my.cift/', {
    address: '3FZbgi29cpjq2GjdwV8eyHuJJnkLtktZc5',
    name: 'ของขวัญปีใหม่',
    year: '2027',
  });
  const svg = renderQrSvg(url, { qrcodeFn: qrcodeVendor });
  assert.match(svg, /^<svg[^>]+shape-rendering="crispEdges"/);
  assert.match(svg, /<path d="M/);
  assert.ok(svg.length > 500);
});
