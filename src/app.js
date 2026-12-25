import {
  buildGiftUrl,
  buildReceiptModel,
  fetchWalletSnapshot,
  formatBtc,
  formatUsd,
  generateChartSvg,
  parseGiftParams,
  validateBitcoinAddress,
} from './bitcoin.js';
import { renderQrSvg } from './qr.js';
import { applyThemeToDocument, DEFAULT_YEAR, getYearTheme, normalizeYear } from './themes.js';

const $ = (id) => document.getElementById(id);

const els = {
  ambientCanvas: $('ambient-canvas'),
  lightVeil: $('light-veil'),
  dynamicPrintPage: $('dynamic-print-page'),
  printReceipt: $('print-receipt'),

  // Creator view
  creatorView: $('creator-view'),
  creatorEditionPill: $('creator-edition-pill'),
  giftForm: $('gift-form'),
  inputAddress: $('input-address'),
  addressHint: $('address-hint'),
  inputName: $('input-name'),
  inputYear: $('input-year'),
  customYearField: $('custom-year-field'),
  inputCustomYear: $('input-custom-year'),
  inputMessage: $('input-message'),
  creatorStatus: $('creator-status'),
  btnFetchPreview: $('btn-fetch-preview'),
  btnCreatorPrint: $('btn-creator-print'),
  btnPreviewCinematic: $('btn-preview-cinematic'),
  btnCopyLink: $('btn-copy-link'),
  shareBox: $('share-box'),
  shareUrlOutput: $('share-url-output'),
  btnCopyLinkInline: $('btn-copy-link-inline'),
  screenReceiptPreview: $('screen-receipt-preview'),

  // Gift view
  giftView: $('gift-view'),
  giftEditionPill: $('gift-edition-pill'),
  btnSkipIntro: $('btn-skip-intro'),
  btnGotoCreator: $('btn-goto-creator'),
  sealStage: $('seal-stage'),
  sealKicker: $('seal-kicker'),
  sealYear: $('seal-year'),
  sealRecipient: $('seal-recipient'),
  sealMessage: $('seal-message'),
  sealCtaLabel: $('seal-cta-label'),
  sealSyncStatus: $('seal-sync-status'),
  btnUnseal: $('btn-unseal'),

  vaultStage: $('vault-stage'),
  vaultHeadline: $('vault-headline'),
  vaultYearDisplay: $('vault-year-display'),
  vaultTagline: $('vault-tagline'),
  vaultRecipientBadge: $('vault-recipient-badge'),
  vaultMessage: $('vault-message'),
  giftErrorBanner: $('gift-error-banner'),
  giftWarningBanner: $('gift-warning-banner'),
  vaultSpotRate: $('vault-spot-rate'),
  vaultBtcAmount: $('vault-btc-amount'),
  vaultUsdAmount: $('vault-usd-amount'),
  vaultChartWrap: $('vault-chart-wrap'),
  vaultTxCount: $('vault-tx-count'),
  vaultActivityList: $('vault-activity-list'),
  vaultAddress: $('vault-address'),
  btnGiftPrint: $('btn-gift-print'),
  btnViewMempool: $('btn-view-mempool'),
  btnCopyAddress: $('btn-copy-address'),
  btnCopyGiftUrl: $('btn-copy-gift-url'),
  btnReplay: $('btn-replay'),
  vaultSignature: $('vault-signature'),
};

const state = {
  mode: 'creator',
  theme: getYearTheme(DEFAULT_YEAR),
  model: null,
  giftUrl: '',
  fetchCache: new Map(), // address -> snapshot promise/result
  unsealed: false,
  particleBurstFn: null,
};

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getBaseUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}

function getSelectedCreatorYear() {
  if (els.inputYear.value === 'custom') {
    return normalizeYear(els.inputCustomYear.value || DEFAULT_YEAR);
  }
  return normalizeYear(els.inputYear.value);
}

function getCreatorFormValues() {
  const addrCheck = validateBitcoinAddress(els.inputAddress.value);
  return {
    addrCheck,
    address: addrCheck.address,
    name: els.inputName.value.trim().slice(0, 64) || 'My Wallet',
    year: getSelectedCreatorYear(),
    message: els.inputMessage.value.trim().slice(0, 140),
  };
}

function setBanner(el, text, variant = '') {
  if (!text) {
    el.hidden = true;
    el.textContent = '';
    el.className = 'status-banner';
    return;
  }
  el.hidden = false;
  el.textContent = text;
  el.className = `status-banner ${variant}`.trim();
}

async function copyText(text, buttonEl, doneLabel = 'Copied!') {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  if (buttonEl) {
    const prev = buttonEl.textContent;
    buttonEl.textContent = doneLabel;
    setTimeout(() => {
      buttonEl.textContent = prev;
    }, 1800);
  }
}

/* =========================================================
   RECEIPT RENDERING (58MM THERMAL PREVIEW + PRINT SURFACE)
   ========================================================= */
function buildReceiptHtml(model, theme, giftUrl) {
  const headingHtml = theme.printHeadingLines.map(escapeHtml).join('<br>');
  const chartSvg = generateChartSvg(model.chartPoints, { variant: 'print' });
  const qrTarget = giftUrl || `https://mempool.space/address/${encodeURIComponent(model.address)}`;
  const qrSvg = model.address ? renderQrSvg(qrTarget, { margin: 3 }) : '';

  const activityHtml = model.recentActivity.length > 0
    ? model.recentActivity
        .map(
          (item) => `
          <li class="receipt-activity-item">
            <span class="receipt-act-date">${escapeHtml(item.date)}</span>
            <span class="receipt-act-usd">${escapeHtml(item.valueUsdFormatted)}</span>
            <span class="receipt-act-amt">${escapeHtml(item.amountFormatted)}</span>
          </li>`,
        )
        .join('')
    : '<li class="receipt-activity-empty">NO ON-CHAIN ACTIVITY YET</li>';

  const noteHtml = model.message
    ? `<div class="receipt-note">&ldquo;${escapeHtml(model.message)}&rdquo;</div>`
    : '';

  return `
    <div class="receipt-doc">
      <div class="receipt-header">
        <h1>${headingHtml}</h1>
      </div>

      <div class="receipt-divider"></div>

      <div class="receipt-balance">
        <div class="receipt-balance-label">Total Balance</div>
        <div class="receipt-balance-btc">${escapeHtml(model.totalBalanceBtcFormatted)} BTC</div>
        <div class="receipt-balance-usd">&approx; ${escapeHtml(model.totalUsdFormatted)}</div>
      </div>

      <div class="receipt-divider"></div>

      <div class="receipt-chart">
        <div class="receipt-chart-head">
          <span>PORTFOLIO</span>
          <span>USD</span>
        </div>
        <div class="receipt-chart-box">${chartSvg}</div>
      </div>

      <div class="receipt-divider"></div>

      <div class="receipt-activity">
        <div class="receipt-activity-title">ACTIVITY</div>
        <ul class="receipt-activity-list">${activityHtml}</ul>
      </div>

      <div class="receipt-divider-dashed"></div>

      <div class="receipt-footer">
        ${qrSvg ? `<div class="receipt-qr">${qrSvg}</div>` : ''}
        <div class="receipt-scan-hint">SCAN TO OPEN LIVE GIFT</div>
        ${noteHtml}
        <div class="receipt-wallet-name">${escapeHtml(model.name)}</div>
        <div class="receipt-wallet-addr">${escapeHtml(model.address || 'Enter a Bitcoin address')}</div>
        <div class="receipt-signature">${escapeHtml(theme.signature)}</div>
      </div>
    </div>
  `;
}

function updateReceiptSurfaces(model, theme, giftUrl) {
  state.model = model;
  state.giftUrl = giftUrl;
  const html = buildReceiptHtml(model, theme, giftUrl);
  els.printReceipt.innerHTML = html;
  els.screenReceiptPreview.innerHTML = html;
}

/**
 * Measures the exact printed height of the 58mm receipt and updates @page height
 * so thermal printers & Save-to-PDF produce one seamless single-page strip.
 */
function syncPrintPageSize() {
  const probe = document.createElement('div');
  probe.style.position = 'fixed';
  probe.style.left = '-9999px';
  probe.style.top = '0';
  probe.style.width = '58mm';
  probe.style.padding = '2mm 1.5mm 4mm';
  probe.style.visibility = 'hidden';
  probe.innerHTML = els.printReceipt.innerHTML;
  document.body.appendChild(probe);

  const heightPx = probe.getBoundingClientRect().height;
  probe.remove();

  if (heightPx > 40) {
    const heightMm = Math.max(90, Math.ceil((heightPx * 25.4) / 96) + 10);
    els.dynamicPrintPage.textContent = `@page { size: 58mm ${heightMm}mm; margin: 0; }`;
  }
}

async function triggerPrint() {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  syncPrintPageSize();
  window.print();
}

/* =========================================================
   DATA LOADING WITH IN-MEMORY CACHE
   ========================================================= */
async function loadSnapshot(address, { force = false } = {}) {
  if (!force && state.fetchCache.has(address)) {
    return state.fetchCache.get(address);
  }
  const promise = fetchWalletSnapshot(address).catch((err) => {
    state.fetchCache.delete(address);
    throw err;
  });
  state.fetchCache.set(address, promise);
  return promise;
}

/* =========================================================
   CREATOR MODE
   ========================================================= */
function renderCreatorPlaceholder() {
  const { addrCheck, name, year, message } = getCreatorFormValues();
  const theme = getYearTheme(year);
  state.theme = theme;
  applyThemeToDocument(theme);
  els.creatorEditionPill.textContent = theme.editionLabel;

  const sampleAddress = addrCheck.valid ? addrCheck.address : '';
  const giftUrl = sampleAddress
    ? buildGiftUrl(getBaseUrl(), { address: sampleAddress, name, year, message })
    : '';

  if (giftUrl) {
    els.shareBox.hidden = false;
    els.shareUrlOutput.value = giftUrl;
  } else {
    els.shareBox.hidden = true;
    els.shareUrlOutput.value = '';
  }

  // Keep already-fetched model if address matches, just refresh name/year/message/QR.
  if (state.model && sampleAddress && state.model.address === sampleAddress) {
    const updated = { ...state.model, name, year, message };
    updateReceiptSurfaces(updated, theme, giftUrl);
    return;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const placeholderModel = buildReceiptModel({
    address: sampleAddress,
    name,
    year,
    message,
    currentPrice: 0,
    history: [],
    exactBalanceSats: 0,
    priceHistory: [],
    nowSec,
  });
  updateReceiptSurfaces(placeholderModel, theme, giftUrl);
}

async function fetchAndRenderCreator({ force = false } = {}) {
  const { addrCheck, address, name, year, message } = getCreatorFormValues();
  if (!addrCheck.valid) {
    els.addressHint.textContent = addrCheck.error;
    els.addressHint.classList.add('error');
    setBanner(els.creatorStatus, addrCheck.error, 'status-error');
    els.inputAddress.focus();
    return false;
  }

  els.addressHint.textContent = 'ใส่เฉพาะ Public Address เท่านั้น ห้ามใส่ Private Key หรือ Seed Phrase';
  els.addressHint.classList.remove('error');

  const theme = getYearTheme(year);
  state.theme = theme;
  applyThemeToDocument(theme);

  els.btnFetchPreview.disabled = true;
  els.btnCreatorPrint.disabled = true;
  setBanner(els.creatorStatus, 'กำลังดึงยอดคงเหลือและกราฟราคาจากบล็อกเชน...');

  try {
    const snap = await loadSnapshot(address, { force });
    const giftUrl = buildGiftUrl(getBaseUrl(), { address, name, year, message });
    const model = buildReceiptModel({
      address,
      name,
      year,
      message,
      currentPrice: snap.currentPrice,
      history: snap.history,
      exactBalanceSats: snap.exactBalanceSats,
      priceHistory: snap.priceHistory,
      nowSec: snap.nowSec,
    });
    updateReceiptSurfaces(model, theme, giftUrl);
    els.shareBox.hidden = false;
    els.shareUrlOutput.value = giftUrl;

    if (snap.warnings.length > 0) {
      setBanner(els.creatorStatus, `โหลดสำเร็จ (${snap.warnings.join(' · ')})`, 'status-warn');
    } else {
      setBanner(
        els.creatorStatus,
        `พร้อมพิมพ์แล้ว · ยอดคงเหลือ ${model.totalBalanceBtcFormatted} BTC (${model.totalUsdFormatted})`,
      );
    }
    return true;
  } catch (err) {
    setBanner(els.creatorStatus, err.message || 'ดึงข้อมูลไม่สำเร็จ', 'status-error');
    return false;
  } finally {
    els.btnFetchPreview.disabled = false;
    els.btnCreatorPrint.disabled = false;
  }
}

/* =========================================================
   CINEMATIC GIFT MODE
   ========================================================= */
function animateBtcCounter(targetSats, durationMs = 1500) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    els.vaultBtcAmount.textContent = formatBtc(targetSats);
    return;
  }
  const start = performance.now();
  const tick = (now) => {
    const progress = Math.min(1, (now - start) / durationMs);
    const eased = 1 - Math.pow(1 - progress, 4);
    const currentSats = Math.round(targetSats * eased);
    els.vaultBtcAmount.textContent = formatBtc(currentSats);
    if (progress < 1) {
      requestAnimationFrame(tick);
    } else {
      els.vaultBtcAmount.textContent = formatBtc(targetSats);
    }
  };
  requestAnimationFrame(tick);
}

function populateVault(model, theme, warnings = []) {
  els.vaultHeadline.textContent = theme.cinematicHeadline;
  els.vaultYearDisplay.textContent = theme.cinematicYear;
  els.vaultTagline.textContent = theme.cinematicTagline;
  els.vaultRecipientBadge.textContent = model.name;
  els.vaultSignature.textContent = theme.signature;

  if (model.message) {
    els.vaultMessage.hidden = false;
    els.vaultMessage.textContent = `“${model.message}”`;
  } else {
    els.vaultMessage.hidden = true;
    els.vaultMessage.textContent = '';
  }

  els.vaultSpotRate.textContent = model.currentPrice > 0
    ? `1 BTC = ${formatUsd(model.currentPrice, { compact: true })}`
    : '';
  els.vaultUsdAmount.textContent = `≈ ${model.totalUsdFormatted}`;
  els.vaultChartWrap.innerHTML = generateChartSvg(model.chartPoints, { variant: 'screen' });
  els.vaultAddress.textContent = model.address;
  els.btnViewMempool.href = `https://mempool.space/address/${encodeURIComponent(model.address)}`;
  els.vaultTxCount.textContent = model.recentActivity.length > 0
    ? `${model.recentActivity.length} LATEST`
    : 'NO TXS';

  els.vaultActivityList.innerHTML = '';
  if (model.recentActivity.length === 0) {
    const li = document.createElement('li');
    li.className = 'act-empty';
    li.textContent = 'Waiting for first on-chain deposit';
    els.vaultActivityList.appendChild(li);
  } else {
    for (const item of model.recentActivity) {
      const li = document.createElement('li');
      li.className = 'vault-activity-row';

      const dateCell = document.createElement('span');
      if (item.txid) {
        const a = document.createElement('a');
        a.href = `https://mempool.space/tx/${encodeURIComponent(item.txid)}`;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = item.date;
        dateCell.appendChild(a);
      } else {
        dateCell.textContent = item.date;
      }

      const usdCell = document.createElement('span');
      usdCell.className = 'act-usd';
      usdCell.textContent = item.valueUsdFormatted;

      const btcCell = document.createElement('span');
      btcCell.className = `act-btc ${item.isPositive ? 'pos' : 'neg'}`;
      btcCell.textContent = `${item.amountFormatted} BTC`;

      li.append(dateCell, usdCell, btcCell);
      els.vaultActivityList.appendChild(li);
    }
  }

  setBanner(els.giftErrorBanner, '');
  if (warnings.length > 0) {
    setBanner(els.giftWarningBanner, warnings.join(' · '), 'status-warn');
  } else {
    setBanner(els.giftWarningBanner, '');
  }
}

async function revealVault({ skipAnimation = false } = {}) {
  if (state.unsealed && !skipAnimation) return;
  state.unsealed = true;
  els.btnSkipIntro.hidden = true;

  const reduceMotion = skipAnimation || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const veil = els.lightVeil;

  if (!reduceMotion) {
    if (state.particleBurstFn) state.particleBurstFn();
    veil.classList.add('active');
    requestAnimationFrame(() => veil.classList.add('ignite'));
    await new Promise((r) => setTimeout(r, 380));
  }

  els.sealStage.hidden = true;
  els.vaultStage.hidden = false;
  els.vaultStage.classList.remove('revealed');
  void els.vaultStage.offsetWidth;
  els.vaultStage.classList.add('revealed');

  if (!reduceMotion) {
    veil.classList.add('open');
    setTimeout(() => {
      veil.classList.remove('active', 'ignite', 'open');
    }, 1050);
  }

  if (state.model) {
    animateBtcCounter(state.model.totalBalanceSats, reduceMotion ? 0 : 1550);
  } else {
    els.vaultBtcAmount.textContent = '…';
  }
}

async function openGiftMode(params) {
  state.mode = 'gift';
  state.unsealed = false;
  state.model = null;

  const theme = getYearTheme(params.year);
  state.theme = theme;
  applyThemeToDocument(theme);
  document.title = `${params.name} · ${theme.year} Bitcoin Gift — my.cift`;

  els.creatorView.hidden = true;
  els.giftView.hidden = false;
  els.sealStage.hidden = false;
  els.vaultStage.hidden = true;
  els.btnSkipIntro.hidden = false;

  els.giftEditionPill.textContent = theme.editionLabel;
  els.sealKicker.textContent = theme.editionLabel;
  els.sealYear.textContent = theme.cinematicYear;
  els.sealRecipient.textContent = params.name;
  els.sealCtaLabel.textContent = theme.sealLabel;

  if (params.message) {
    els.sealMessage.hidden = false;
    els.sealMessage.textContent = `“${params.message}”`;
  } else {
    els.sealMessage.hidden = true;
  }

  const addrCheck = validateBitcoinAddress(params.address);
  if (!addrCheck.valid) {
    els.sealSyncStatus.textContent = addrCheck.error;
    setBanner(els.giftErrorBanner, addrCheck.error, 'status-error');
    els.vaultStage.hidden = false;
    els.sealStage.hidden = true;
    els.btnSkipIntro.hidden = true;
    return;
  }

  const giftUrl = buildGiftUrl(getBaseUrl(), {
    address: addrCheck.address,
    name: params.name,
    year: theme.year,
    message: params.message,
  });

  els.sealSyncStatus.textContent = 'Syncing live on-chain vault...';
  setBanner(els.giftErrorBanner, '');
  setBanner(els.giftWarningBanner, '');

  try {
    const snap = await loadSnapshot(addrCheck.address);
    const model = buildReceiptModel({
      address: addrCheck.address,
      name: params.name,
      year: theme.year,
      message: params.message,
      currentPrice: snap.currentPrice,
      history: snap.history,
      exactBalanceSats: snap.exactBalanceSats,
      priceHistory: snap.priceHistory,
      nowSec: snap.nowSec,
    });
    populateVault(model, theme, snap.warnings);
    updateReceiptSurfaces(model, theme, giftUrl);
    els.sealSyncStatus.textContent = 'On-chain vault verified · Ready to unseal';
    if (state.unsealed) {
      animateBtcCounter(model.totalBalanceSats, 900);
    }
  } catch (err) {
    const fallback = buildReceiptModel({
      address: addrCheck.address,
      name: params.name,
      year: theme.year,
      message: params.message,
      currentPrice: 0,
      history: [],
      exactBalanceSats: 0,
      priceHistory: [],
    });
    populateVault(fallback, theme, []);
    updateReceiptSurfaces(fallback, theme, giftUrl);
    els.sealSyncStatus.textContent = 'Tap to open (live network unavailable)';
    setBanner(els.giftErrorBanner, err.message || 'ไม่สามารถดึงข้อมูลบล็อกเชนได้', 'status-error');
  }
}

function openCreatorMode(prefill = null) {
  state.mode = 'creator';
  document.title = 'my.cift — Cinematic Bitcoin Gift & 58mm Receipt';
  els.giftView.hidden = true;
  els.creatorView.hidden = false;

  if (prefill?.address) {
    els.inputAddress.value = prefill.address;
    els.inputName.value = prefill.name || 'My Wallet';
    els.inputMessage.value = prefill.message || '';
    const yr = normalizeYear(prefill.year);
    if (['2027', '2026', '2028'].includes(yr)) {
      els.inputYear.value = yr;
      els.customYearField.hidden = true;
    } else {
      els.inputYear.value = 'custom';
      els.customYearField.hidden = false;
      els.inputCustomYear.value = yr;
    }
  }
  renderCreatorPlaceholder();
}

function routeFromLocation() {
  const params = parseGiftParams(window.location.hash, window.location.search);
  if (params.hasGift) {
    openGiftMode(params);
  } else {
    openCreatorMode();
  }
}

/* =========================================================
   AMBIENT GOLD DUST CANVAS
   ========================================================= */
function initAmbientCanvas() {
  const canvas = els.ambientCanvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) return;

  let width = 0;
  let height = 0;
  const motes = [];
  const sparks = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize);

  const count = Math.min(64, Math.max(28, Math.floor(width / 22)));
  for (let i = 0; i < count; i++) {
    motes.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.7 + Math.random() * 1.9,
      vy: -(0.14 + Math.random() * 0.34),
      vx: (Math.random() - 0.5) * 0.22,
      alpha: 0.14 + Math.random() * 0.42,
      phase: Math.random() * Math.PI * 2,
    });
  }

  state.particleBurstFn = () => {
    const cx = width / 2;
    const cy = height / 2;
    for (let i = 0; i < 42; i++) {
      const angle = (Math.PI * 2 * i) / 42 + (Math.random() - 0.5) * 0.25;
      const speed = 2.2 + Math.random() * 5.6;
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 1.2 + Math.random() * 2.4,
        life: 1,
      });
    }
  };

  function frame(ts) {
    if (!document.hidden) {
      ctx.clearRect(0, 0, width, height);
      const rgb = state.theme.palette.particleRgb || '242, 206, 114';

      for (const m of motes) {
        m.x += m.vx + Math.sin(ts * 0.0005 + m.phase) * 0.12;
        m.y += m.vy;
        if (m.y < -12) {
          m.y = height + 12;
          m.x = Math.random() * width;
        }
        if (m.x < -12) m.x = width + 12;
        if (m.x > width + 12) m.x = -12;

        const twinkle = 0.65 + 0.35 * Math.sin(ts * 0.0018 + m.phase);
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${(m.alpha * twinkle).toFixed(3)})`;
        ctx.fill();
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.96;
        s.vy *= 0.96;
        s.life -= 0.018;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * s.life, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${(s.life * 0.9).toFixed(3)})`;
        ctx.fill();
      }
    }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

/* =========================================================
   EVENT WIRING
   ========================================================= */
function bindEvents() {
  for (const input of [els.inputAddress, els.inputName, els.inputMessage, els.inputCustomYear]) {
    input.addEventListener('input', renderCreatorPlaceholder);
  }

  els.inputYear.addEventListener('change', () => {
    els.customYearField.hidden = els.inputYear.value !== 'custom';
    renderCreatorPlaceholder();
  });

  els.giftForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await fetchAndRenderCreator({ force: true });
  });

  els.btnCreatorPrint.addEventListener('click', async () => {
    const { addrCheck } = getCreatorFormValues();
    if (!addrCheck.valid) {
      await fetchAndRenderCreator();
      return;
    }
    if (!state.model || state.model.address !== addrCheck.address || state.model.currentPrice === 0) {
      const ok = await fetchAndRenderCreator();
      if (!ok) return;
    }
    await triggerPrint();
  });

  els.btnPreviewCinematic.addEventListener('click', () => {
    const { addrCheck, address, name, year, message } = getCreatorFormValues();
    if (!addrCheck.valid) {
      setBanner(els.creatorStatus, addrCheck.error, 'status-error');
      els.inputAddress.focus();
      return;
    }
    const url = buildGiftUrl(getBaseUrl(), { address, name, year, message });
    window.location.hash = url.split('#')[1];
  });

  const handleCopyCreatorLink = () => {
    const { addrCheck, address, name, year, message } = getCreatorFormValues();
    if (!addrCheck.valid) {
      setBanner(els.creatorStatus, addrCheck.error, 'status-error');
      els.inputAddress.focus();
      return;
    }
    const url = buildGiftUrl(getBaseUrl(), { address, name, year, message });
    els.shareBox.hidden = false;
    els.shareUrlOutput.value = url;
    copyText(url, els.btnCopyLink, 'คัดลอกลิงก์แล้ว!');
  };

  els.btnCopyLink.addEventListener('click', handleCopyCreatorLink);
  els.btnCopyLinkInline.addEventListener('click', () => {
    copyText(els.shareUrlOutput.value, els.btnCopyLinkInline, 'Copied');
  });

  // Gift view actions
  els.btnUnseal.addEventListener('click', () => revealVault({ skipAnimation: false }));
  els.btnSkipIntro.addEventListener('click', () => revealVault({ skipAnimation: true }));
  els.btnGiftPrint.addEventListener('click', triggerPrint);
  els.btnCopyAddress.addEventListener('click', () => {
    if (state.model) copyText(state.model.address, els.btnCopyAddress, 'Address Copied');
  });
  els.btnCopyGiftUrl.addEventListener('click', () => {
    copyText(state.giftUrl || window.location.href, els.btnCopyGiftUrl, 'Link Copied');
  });
  els.btnReplay.addEventListener('click', () => {
    state.unsealed = false;
    els.vaultStage.hidden = true;
    els.sealStage.hidden = false;
    els.btnSkipIntro.hidden = false;
  });
  els.btnGotoCreator.addEventListener('click', () => {
    const prefill = state.model
      ? {
          address: state.model.address,
          name: state.model.name,
          year: state.model.year,
          message: state.model.message,
        }
      : null;
    history.pushState(null, '', getBaseUrl());
    openCreatorMode(prefill);
  });

  window.addEventListener('hashchange', routeFromLocation);
  window.addEventListener('popstate', routeFromLocation);
  window.addEventListener('beforeprint', syncPrintPageSize);
}

initAmbientCanvas();
bindEvents();
routeFromLocation();
