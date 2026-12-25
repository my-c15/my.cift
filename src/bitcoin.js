import { DEFAULT_THEME_ID, DEFAULT_YEAR, normalizeThemeId, normalizeYear } from './themes/index.js';

const SATS_PER_BTC = 100_000_000;
const DAY_SEC = 86_400;
const CHUNK_DAYS = 300;
const MAX_PRICE_CHUNKS = 6;
const NINETY_DAYS_SEC = 90 * DAY_SEC;
const MONTH_STEP_SEC = 30 * DAY_SEC;

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]+$/;
const BECH32_RE = /^(bc1)[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{11,87}$/;
const PRIVATE_KEY_RE = /^(5[HJK][1-9A-HJ-NP-Za-km-z]{49}|[KL][1-9A-HJ-NP-Za-km-z]{51}|[xyzYZtuv]prv[1-9A-HJ-NP-Za-km-z]{20,})$/;

export function validateBitcoinAddress(raw) {
  const address = String(raw ?? '').trim();
  if (!address) {
    return { valid: false, address: '', error: 'กรุณาใส่ Bitcoin address' };
  }
  if (address.split(/\s+/).length >= 12 || PRIVATE_KEY_RE.test(address)) {
    return {
      valid: false,
      address,
      error: 'ห้ามใส่ Private Key หรือ Seed Phrase — ใช้เฉพาะ Public Bitcoin Address เท่านั้น',
    };
  }
  if (/\s/.test(address)) {
    return { valid: false, address, error: 'Bitcoin address ต้องไม่มีช่องว่าง' };
  }

  const lower = address.toLowerCase();
  if (lower.startsWith('bc1')) {
    if (address !== lower && address !== address.toUpperCase()) {
      return { valid: false, address, error: 'Bech32 address ห้ามผสมตัวพิมพ์เล็ก-ใหญ่' };
    }
    if (BECH32_RE.test(lower)) {
      return { valid: true, address: lower };
    }
    return { valid: false, address, error: 'รูปแบบ bc1 address ไม่ถูกต้อง' };
  }

  if ((address.startsWith('1') || address.startsWith('3')) && address.length >= 26 && address.length <= 35 && BASE58_RE.test(address)) {
    return { valid: true, address };
  }

  return { valid: false, address, error: 'รูปแบบ Bitcoin address ไม่ถูกต้อง (รองรับ bc1..., 1..., 3...)' };
}

export function parseGiftParams(hash = '', search = '') {
  const hashStr = String(hash || '').replace(/^#\/?/, '');
  const searchStr = String(search || '').replace(/^\?/, '');

  const hashParams = new URLSearchParams(hashStr);
  const searchParams = new URLSearchParams(searchStr);
  const pick = (...keys) => {
    for (const k of keys) {
      const hv = hashParams.get(k);
      if (hv !== null && hv !== '') return hv;
    }
    for (const k of keys) {
      const sv = searchParams.get(k);
      if (sv !== null && sv !== '') return sv;
    }
    return '';
  };

  const address = pick('a', 'address').trim();
  const name = pick('n', 'name').trim().slice(0, 64) || 'My Wallet';
  const year = normalizeYear(pick('y', 'year') || DEFAULT_YEAR);
  const theme = normalizeThemeId(pick('t', 'theme') || DEFAULT_THEME_ID);
  const message = pick('m', 'msg', 'message').trim().slice(0, 140);

  return {
    hasGift: Boolean(address),
    address,
    name,
    year,
    theme,
    message,
  };
}

export function buildGiftUrl(baseUrl, { address, name, year, theme = DEFAULT_THEME_ID, message }) {
  const cleanBase = String(baseUrl || '').split('#')[0].split('?')[0];
  const params = new URLSearchParams();
  params.set('a', String(address || '').trim());
  const cleanName = String(name || '').trim().slice(0, 64);
  if (cleanName) params.set('n', cleanName);
  params.set('y', normalizeYear(year));
  params.set('t', normalizeThemeId(theme));
  const cleanMsg = String(message || '').trim().slice(0, 140);
  if (cleanMsg) params.set('m', cleanMsg);
  return `${cleanBase}#${params.toString()}`;
}

export function computeAddressHistory(address, txs, exactBalanceSats = null, nowSec = Math.floor(Date.now() / 1000)) {
  const sorted = [...(txs || [])].sort((a, b) => {
    const ta = a?.status?.block_time ?? Number.MAX_SAFE_INTEGER;
    const tb = b?.status?.block_time ?? Number.MAX_SAFE_INTEGER;
    return ta - tb;
  });

  const deltas = sorted.map((tx) => {
    let delta = 0;
    for (const input of tx.vin || []) {
      const prev = input?.prevout;
      if (prev?.scriptpubkey_address === address) {
        delta -= Number(prev.value || 0);
      }
    }
    for (const output of tx.vout || []) {
      if (output?.scriptpubkey_address === address) {
        delta += Number(output.value || 0);
      }
    }
    return {
      txid: tx.txid || '',
      confirmed: Boolean(tx?.status?.confirmed),
      timestamp: Number(tx?.status?.block_time ?? nowSec),
      deltaSats: delta,
    };
  });

  // Anchor starting balance so addresses with >50 historical txs still end on exact on-chain balance.
  const sumDelta = deltas.reduce((acc, item) => acc + item.deltaSats, 0);
  let running = exactBalanceSats !== null && exactBalanceSats !== undefined
    ? Math.max(0, Number(exactBalanceSats) - sumDelta)
    : 0;

  return deltas.map((item) => {
    running = Math.max(0, running + item.deltaSats);
    return {
      ...item,
      balanceSats: running,
    };
  });
}

export function findPriceAt(priceHistory, ts, fallbackPrice) {
  if (!priceHistory || priceHistory.length === 0) {
    return fallbackPrice;
  }
  let lo = 0;
  let hi = priceHistory.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (priceHistory[mid][0] <= ts) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans >= 0 ? priceHistory[ans][1] : priceHistory[0][1];
}

export function formatUtcDate(tsSec) {
  const d = new Date(tsSec * 1000);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${months[d.getUTCMonth()]} ${day}, ${d.getUTCFullYear()}`;
}

export function formatUsd(value, { compact = false } = {}) {
  const num = Number.isFinite(value) ? value : 0;
  if (compact) {
    return `$${Math.round(num).toLocaleString('en-US')}`;
  }
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatBtc(sats) {
  return (Number(sats || 0) / SATS_PER_BTC).toFixed(8);
}

export function buildReceiptModel({
  address,
  name,
  year,
  message = '',
  currentPrice = 0,
  history = [],
  exactBalanceSats = null,
  priceHistory = [],
  nowSec = Math.floor(Date.now() / 1000),
}) {
  const sortedPrices = [...priceHistory].sort((a, b) => a[0] - b[0]);
  const totalBalanceSats = exactBalanceSats !== null && exactBalanceSats !== undefined
    ? Math.max(0, Number(exactBalanceSats))
    : (history.length > 0 ? history[history.length - 1].balanceSats : 0);

  const totalBalanceBtc = totalBalanceSats / SATS_PER_BTC;
  const totalUsd = totalBalanceBtc * currentPrice;

  const recentActivity = [...history]
    .reverse()
    .slice(0, 10)
    .map((h) => {
      const amountBtc = h.deltaSats / SATS_PER_BTC;
      const priceAtTx = findPriceAt(sortedPrices, h.timestamp, currentPrice);
      const valUsd = Math.abs(amountBtc * priceAtTx);
      const sign = amountBtc >= 0 ? '+' : '';
      return {
        txid: h.txid,
        confirmed: h.confirmed,
        timestamp: h.timestamp,
        date: formatUtcDate(h.timestamp),
        amountBtc,
        amountFormatted: `${sign}${amountBtc.toFixed(8)}`,
        valueUsd: valUsd,
        valueUsdFormatted: `$${valUsd.toFixed(2)}`,
        isPositive: amountBtc >= 0,
      };
    });

  const firstTxTs = history.length > 0 ? history[0].timestamp : nowSec - NINETY_DAYS_SEC;
  const chartStartTs = Math.min(firstTxTs - NINETY_DAYS_SEC, nowSec - MONTH_STEP_SEC);
  const chartPoints = [];

  for (let currTs = chartStartTs; currTs < nowSec; currTs += MONTH_STEP_SEC) {
    const balSats = findBalanceAt(history, currTs);
    const btc = balSats / SATS_PER_BTC;
    const price = findPriceAt(sortedPrices, currTs, currentPrice);
    chartPoints.push({ ts: currTs, btc, usd: btc * price });
  }
  chartPoints.push({ ts: nowSec, btc: totalBalanceBtc, usd: totalUsd });

  return {
    address,
    name: name || 'My Wallet',
    year: normalizeYear(year),
    message: message || '',
    generatedDate: formatUtcDate(nowSec).toUpperCase(),
    currentPrice,
    totalBalanceSats,
    totalBalanceBtc,
    totalBalanceBtcFormatted: formatBtc(totalBalanceSats),
    totalUsd,
    totalUsdFormatted: formatUsd(totalUsd),
    totalUsdPlain: `$${totalUsd.toFixed(2)}`,
    recentActivity,
    chartPoints,
  };
}

function findBalanceAt(history, ts) {
  let bal = 0;
  for (const h of history) {
    if (h.timestamp <= ts) {
      bal = h.balanceSats;
    } else {
      break;
    }
  }
  return bal;
}

function computeNiceStep(range, targetTicks = 4) {
  const raw = range <= 0 ? 1 : range / targetTicks;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const residual = raw / mag;
  if (residual > 5) return 10 * mag;
  if (residual > 2) return 5 * mag;
  if (residual > 1) return 2 * mag;
  return mag;
}

export function generateChartSvg(chartPoints, { variant = 'screen' } = {}) {
  if (!chartPoints || chartPoints.length === 0) {
    return '';
  }

  const isPrint = variant === 'print';
  const width = isPrint ? 220 : 560;
  const height = isPrint ? 132 : 210;
  const padLeft = isPrint ? 4 : 10;
  const padRight = isPrint ? 6 : 14;
  const padTop = isPrint ? 12 : 18;
  const padBottom = isPrint ? 22 : 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const plotBottom = padTop + plotH;

  const minTs = chartPoints[0].ts;
  const maxTs = chartPoints[chartPoints.length - 1].ts;
  const timeRange = Math.max(1, maxTs - minTs);

  const values = chartPoints.map((p) => p.usd);
  const rawMax = Math.max(...values, 1);
  const rawMin = Math.max(0, Math.min(...values));
  const range = rawMax - rawMin;
  const effectiveRange = range === 0 ? Math.max(rawMax * 0.2, 1) : range;
  const step = computeNiceStep(range === 0 ? rawMax : range, isPrint ? 4 : 4);

  const mapX = (ts) => padLeft + ((ts - minTs) / timeRange) * plotW;
  const mapY = (usd) => plotBottom - ((usd - rawMin) / effectiveRange) * plotH;

  const coords = chartPoints.map((p) => [mapX(p.ts), mapY(p.usd)]);
  const linePath = coords
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ');

  const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(2)},${plotBottom.toFixed(2)} L${coords[0][0].toFixed(2)},${plotBottom.toFixed(2)} Z`;

  // Horizontal grid lines
  const gridParts = [];
  const startLevel = Math.ceil(rawMin / step) * step;
  for (let level = startLevel; level <= rawMax * 1.001; level += step) {
    const y = mapY(level);
    if (y < padTop - 2 || y > plotBottom + 1) continue;
    const label = formatUsd(level, { compact: true });
    if (isPrint) {
      gridParts.push(
        `<line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="#000" stroke-width="0.9" stroke-dasharray="4,3"/>`,
        `<text x="${padLeft + 1}" y="${(y - 3).toFixed(1)}" font-family="JetBrains Mono, monospace" font-weight="800" font-size="10" fill="#000">${label}</text>`,
      );
    } else {
      gridParts.push(
        `<line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="var(--muted, #53656d)" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="4,5"/>`,
        `<text x="${padLeft + 2}" y="${(y - 5).toFixed(1)}" font-family="Manrope, sans-serif" font-weight="600" font-size="11" fill="var(--muted, #53656d)">${label}</text>`,
      );
    }
  }

  // Year ticks on X axis
  const axisParts = [];
  const startYear = new Date(minTs * 1000).getUTCFullYear();
  const endYear = new Date(maxTs * 1000).getUTCFullYear();
  for (let y = startYear; y <= endYear + 1; y++) {
    const yearTs = Math.floor(Date.UTC(y, 0, 1) / 1000);
    if (yearTs < minTs || yearTs > maxTs) continue;
    const x = mapX(yearTs);
    if (x < padLeft + 14 || x > width - padRight - 14) continue;
    if (isPrint) {
      axisParts.push(
        `<line x1="${x.toFixed(1)}" y1="${plotBottom}" x2="${x.toFixed(1)}" y2="${plotBottom + 4}" stroke="#000" stroke-width="1.6"/>`,
        `<text x="${x.toFixed(1)}" y="${height - 4}" font-family="JetBrains Mono, monospace" font-weight="800" font-size="10.5" fill="#000" text-anchor="middle">${y}</text>`,
      );
    } else {
      axisParts.push(
        `<line x1="${x.toFixed(1)}" y1="${plotBottom}" x2="${x.toFixed(1)}" y2="${plotBottom + 5}" stroke="var(--muted, #53656d)" stroke-opacity="0.35" stroke-width="1.2"/>`,
        `<text x="${x.toFixed(1)}" y="${height - 6}" font-family="Manrope, sans-serif" font-weight="600" font-size="11" fill="var(--muted, #53656d)" text-anchor="middle">${y}</text>`,
      );
    }
  }

  const last = coords[coords.length - 1];

  if (isPrint) {
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">`,
      `<line x1="${padLeft}" y1="${plotBottom}" x2="${width - padRight}" y2="${plotBottom}" stroke="#000" stroke-width="1.2"/>`,
      ...gridParts,
      `<path d="${linePath}" fill="none" stroke="#000" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
      ...axisParts,
      `</svg>`,
    ].join('');
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="screen-chart-svg" role="img" aria-label="Portfolio value over time">`,
    `<defs>`,
    `<linearGradient id="ciftAreaGrad" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0%" stop-color="var(--gold-fill, #d9bf86)" stop-opacity="0.34"/>`,
    `<stop offset="100%" stop-color="var(--gold-fill, #d9bf86)" stop-opacity="0.0"/>`,
    `</linearGradient>`,
    `<linearGradient id="ciftLineGrad" x1="0" y1="0" x2="1" y2="0">`,
    `<stop offset="0%" stop-color="var(--gold-edge, #b8954f)"/>`,
    `<stop offset="55%" stop-color="var(--btc-dot, #d07507)"/>`,
    `<stop offset="100%" stop-color="var(--gold-ink, #7a5c24)"/>`,
    `</linearGradient>`,
    `</defs>`,
    `<line x1="${padLeft}" y1="${plotBottom}" x2="${width - padRight}" y2="${plotBottom}" stroke="var(--muted, #53656d)" stroke-opacity="0.25" stroke-width="1"/>`,
    ...gridParts,
    `<path d="${areaPath}" fill="url(#ciftAreaGrad)" class="chart-area-reveal"/>`,
    `<path d="${linePath}" fill="none" stroke="url(#ciftLineGrad)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" pathLength="1" class="chart-line-reveal"/>`,
    `<circle cx="${last[0].toFixed(2)}" cy="${last[1].toFixed(2)}" r="4.5" fill="var(--btc-dot, #d07507)" class="chart-dot-reveal"/>`,
    `<circle cx="${last[0].toFixed(2)}" cy="${last[1].toFixed(2)}" r="10" fill="var(--btc-dot, #d07507)" fill-opacity="0.22" class="chart-dot-reveal"/>`,
    ...axisParts,
    `</svg>`,
  ].join('');
}

async function fetchJson(url, timeoutMs = 8_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

let cachedPriceHistory = null;
let cachedPriceHistoryEarliest = Infinity;

async function fetchCoinbasePriceHistory(startSec, nowSec) {
  if (cachedPriceHistory && cachedPriceHistory.length > 0 && cachedPriceHistoryEarliest <= startSec) {
    return cachedPriceHistory;
  }

  const totalDays = Math.max(30, Math.ceil((nowSec - startSec) / DAY_SEC));
  const chunkCount = Math.min(MAX_PRICE_CHUNKS, Math.max(1, Math.ceil(totalDays / CHUNK_DAYS)));

  // Fetch all required 300-day chunks in parallel with a tight timeout so slow price feeds never stall the UI.
  const requests = [];
  for (let i = 0; i < chunkCount; i++) {
    const endMs = (nowSec - i * CHUNK_DAYS * DAY_SEC) * 1000;
    const startMs = endMs - CHUNK_DAYS * DAY_SEC * 1000;
    const url = `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400&start=${encodeURIComponent(new Date(startMs).toISOString())}&end=${encodeURIComponent(new Date(endMs).toISOString())}`;
    requests.push(fetchJson(url, 4_500));
  }

  const settled = await Promise.allSettled(requests);
  const all = [];
  for (const res of settled) {
    if (res.status !== 'fulfilled' || !Array.isArray(res.value)) continue;
    for (const row of res.value) {
      if (Array.isArray(row) && row.length >= 5) {
        all.push([Number(row[0]), Number(row[4])]);
      }
    }
  }

  all.sort((a, b) => a[0] - b[0]);
  const deduped = [];
  for (const pt of all) {
    if (deduped.length === 0 || deduped[deduped.length - 1][0] !== pt[0]) {
      deduped.push(pt);
    }
  }
  if (deduped.length > 0) {
    cachedPriceHistory = deduped;
    cachedPriceHistoryEarliest = Math.min(cachedPriceHistoryEarliest, startSec);
  }
  return deduped;
}

export async function fetchWalletSnapshot(address, { onFastSnapshot } = {}) {
  const warnings = [];
  const encodedAddr = encodeURIComponent(address);

  const [priceRes, summaryRes, txsRes] = await Promise.allSettled([
    fetchJson('https://mempool.space/api/v1/prices', 6_000),
    fetchJson(`https://mempool.space/api/address/${encodedAddr}`, 8_000),
    fetchJson(`https://mempool.space/api/address/${encodedAddr}/txs`, 8_000),
  ]);

  let currentPrice = 0;
  if (priceRes.status === 'fulfilled' && typeof priceRes.value?.USD === 'number') {
    currentPrice = priceRes.value.USD;
  } else {
    warnings.push('ดึงราคา BTC ปัจจุบันไม่สำเร็จ');
  }

  let exactBalanceSats = null;
  if (summaryRes.status === 'fulfilled' && summaryRes.value) {
    const c = summaryRes.value.chain_stats || {};
    const m = summaryRes.value.mempool_stats || {};
    exactBalanceSats =
      Number(c.funded_txo_sum || 0) -
      Number(c.spent_txo_sum || 0) +
      Number(m.funded_txo_sum || 0) -
      Number(m.spent_txo_sum || 0);
  }

  let txs = [];
  if (txsRes.status === 'fulfilled' && Array.isArray(txsRes.value)) {
    txs = txsRes.value;
  } else {
    warnings.push('ดึงประวัติธุรกรรมจาก mempool.space ไม่สำเร็จ');
  }

  if (summaryRes.status === 'rejected' && txsRes.status === 'rejected') {
    throw new Error('ไม่สามารถเชื่อมต่อข้อมูลบล็อกเชนได้ กรุณาตรวจสอบ Bitcoin address หรือลองใหม่อีกครั้ง');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const history = computeAddressHistory(address, txs, exactBalanceSats, nowSec);
  const firstTxTs = history.length > 0 ? history[0].timestamp : nowSec - NINETY_DAYS_SEC;

  // Deliver live balance & activity immediately before historical price candles finish.
  if (typeof onFastSnapshot === 'function') {
    onFastSnapshot({
      currentPrice,
      exactBalanceSats,
      history,
      priceHistory: cachedPriceHistory || [],
      nowSec,
      warnings: [...warnings],
    });
  }

  const priceHistory = await fetchCoinbasePriceHistory(firstTxTs - NINETY_DAYS_SEC, nowSec);
  if (priceHistory.length === 0) {
    warnings.push('ใช้ราคาปัจจุบันแทนกราฟราคาย้อนหลังชั่วคราว');
  }

  return {
    currentPrice,
    exactBalanceSats,
    history,
    priceHistory,
    nowSec,
    warnings,
  };
}
