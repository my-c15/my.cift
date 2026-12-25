import {
  buildGiftUrl,
  buildReceiptModel,
  fetchWalletSnapshot,
  formatBtc,
  formatUsd,
  generateChartSvg,
  parseGiftParams,
  validateBitcoinAddress,
} from './bitcoin.js?v=20261225g';
import { CinemaAudio } from './cinema/audio.js?v=20261225g';
import { CinemaEngine } from './cinema/engine.js?v=20261225g';
import { resolveGiftTier } from './cinema/tiers.js?v=20261225g';
import { renderQrSvg } from './qr.js';
import {
  formatShortAddress,
  isWalletSavedOnDevice,
  loadSavedWallets,
  removeWalletFromDevice,
  saveWalletToDevice,
} from './storage.js';
import {
  applyThemeToDocument,
  DEFAULT_THEME_ID,
  DEFAULT_YEAR,
  listThemesForYear,
  normalizeThemeId,
  normalizeYear,
  renderPrintOrnamentSvg,
  resolveTheme,
} from './themes/index.js';

const $ = (id) => document.getElementById(id);

const APPEARANCE_KEY = 'my.cift.appearance';

const els = {
  cinemaCanvas: $('cinema-canvas'),
  ambientCanvas: $('ambient-canvas'),
  cutsceneChrome: $('cutscene-chrome'),
  btnCutsceneSkip: $('btn-cutscene-skip'),
  tierHud: $('tier-hud'),
  tierStars: $('tier-stars'),
  tierLabel: $('tier-label'),
  actionToast: $('action-toast'),
  lightVeil: $('light-veil'),
  dynamicPrintPage: $('dynamic-print-page'),
  printReceipt: $('print-receipt'),

  // Creator view
  creatorView: $('creator-view'),
  savedWalletsSection: $('saved-wallets-section'),
  savedWalletsCount: $('saved-wallets-count'),
  savedWalletsList: $('saved-wallets-list'),
  giftForm: $('gift-form'),
  inputAddress: $('input-address'),
  addressHint: $('address-hint'),
  inputName: $('input-name'),
  inputYear: $('input-year'),
  customYearField: $('custom-year-field'),
  inputCustomYear: $('input-custom-year'),
  themePicker: $('theme-picker'),
  activeEditionTag: $('active-edition-tag'),
  inputMessage: $('input-message'),
  creatorStatus: $('creator-status'),
  btnFetchPreview: $('btn-fetch-preview'),
  btnCreatorPrint: $('btn-creator-print'),
  btnPreviewCinematic: $('btn-preview-cinematic'),
  btnCopyLink: $('btn-copy-link'),
  btnCreatorSave: $('btn-creator-save'),
  shareBox: $('share-box'),
  shareUrlOutput: $('share-url-output'),
  btnCopyLinkInline: $('btn-copy-link-inline'),
  btnCreatorQr: $('btn-creator-qr'),
  creatorQrWrap: $('creator-qr-wrap'),
  previewMeta: $('preview-meta'),
  screenReceiptPreview: $('screen-receipt-preview'),

  // QR Modal
  qrModal: $('qr-modal'),
  qrModalKicker: $('qr-modal-kicker'),
  qrModalTitle: $('qr-modal-title'),
  qrModalSvg: $('qr-modal-svg'),
  qrModalUrl: $('qr-modal-url'),
  btnQrModalCopy: $('btn-qr-modal-copy'),
  btnQrModalClose: $('btn-qr-modal-close'),
  btnQrModalDone: $('btn-qr-modal-done'),

  // Gift view
  giftView: $('gift-view'),
  btnSoundToggle: $('btn-sound-toggle'),
  btnSkipIntro: $('btn-skip-intro'),
  btnGotoCreator: $('btn-goto-creator'),
  sealStage: $('seal-stage'),
  sealCard: $('seal-card'),
  seal3dSlot: $('seal-3d-slot'),
  sealKicker: $('seal-kicker'),
  sealYear: $('seal-year'),
  sealRecipient: $('seal-recipient'),
  sealMessage: $('seal-message'),
  sealSymbol: $('seal-symbol'),
  sealCtaLabel: $('seal-cta-label'),
  sealSyncStatus: $('seal-sync-status'),
  btnUnseal: $('btn-unseal'),

  vaultStage: $('vault-stage'),
  vaultHeadline: $('vault-headline'),
  vaultYearDisplay: $('vault-year-display'),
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
  btnVaultQr: $('btn-vault-qr'),
  vaultQrWrap: $('vault-qr-wrap'),
  btnGiftPrint: $('btn-gift-print'),
  btnViewMempool: $('btn-view-mempool'),
  btnGiftSave: $('btn-gift-save'),
  btnCopyAddress: $('btn-copy-address'),
  btnCopyGiftUrl: $('btn-copy-gift-url'),
  btnReplay: $('btn-replay'),
  vaultSignature: $('vault-signature'),
};

const state = {
  mode: 'creator',
  selectedThemeId: DEFAULT_THEME_ID,
  theme: resolveTheme(DEFAULT_THEME_ID, DEFAULT_YEAR),
  model: null,
  giftUrl: '',
  fetchCache: new Map(),
  unsealed: false,
  sealReady: false,
  sealCharging: false,
  particleBurstFn: null,
  modalQrUrl: '',
  toastTimer: null,
  appearance: 'light',
  loadSeq: 0,
  cinema: null,
  audio: new CinemaAudio(),
};

function ensureCinemaEngine() {
  if (state.cinema) return state.cinema;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    document.documentElement.classList.add('no-webgl');
    return null;
  }
  const engine = new CinemaEngine(els.cinemaCanvas, {
    modelUrl: './assets/models/vault_medallion.glb?v=20261225g',
  });
  if (!engine.supported) {
    document.documentElement.classList.add('no-webgl');
    return null;
  }
  engine.setAppearance(state.appearance);
  engine.setTheme(state.theme.id, state.theme.year);
  engine.bindSlotElement(els.seal3dSlot);
  state.cinema = engine;
  return engine;
}

function updateTierHud(stage) {
  if (!els.cutsceneChrome || !els.tierStars || !els.tierLabel) return;
  els.cutsceneChrome.hidden = false;
  els.cutsceneChrome.dataset.tier = String(stage.level);
  els.cutsceneChrome.style.setProperty('--rarity-color', stage.colorPrimary || '#ffd25a');
  els.cutsceneChrome.style.setProperty('--rarity-accent', stage.colorAccent || '#fff2be');
  requestAnimationFrame(() => els.cutsceneChrome.classList.add('is-active'));

  els.tierLabel.textContent = `TIER ${stage.roman} · ${stage.name.toUpperCase()}`;
  const stars = els.tierStars.querySelectorAll('.tier-star');
  stars.forEach((star, idx) => {
    const num = idx + 1;
    star.classList.toggle('is-lit', num <= stage.level);
    star.classList.toggle('is-current', num === stage.level);
  });
}

function hideTierHud({ immediate = false } = {}) {
  if (!els.cutsceneChrome) return;
  els.cutsceneChrome.classList.remove('is-active');
  if (immediate) {
    els.cutsceneChrome.hidden = true;
    return;
  }
  setTimeout(() => {
    if (!els.cutsceneChrome.classList.contains('is-active')) {
      els.cutsceneChrome.hidden = true;
    }
  }, 400);
}

function updateSoundToggleUi() {
  if (!els.btnSoundToggle) return;
  const muted = state.audio.isMuted();
  els.btnSoundToggle.textContent = muted ? 'Muted' : 'Sound On';
  els.btnSoundToggle.setAttribute('aria-pressed', String(!muted));
}

function getSavedAppearance() {
  try {
    return localStorage.getItem(APPEARANCE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyAppearance(mode, { persist = true } = {}) {
  const next = mode === 'dark' ? 'dark' : 'light';
  state.appearance = next;
  if (next === 'dark') {
    document.documentElement.dataset.appearance = 'dark';
  } else {
    delete document.documentElement.dataset.appearance;
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', next === 'dark' ? '#07090c' : '#d3d9dc');
  }
  for (const btn of document.querySelectorAll('[data-set-appearance]')) {
    const active = btn.dataset.setAppearance === next;
    btn.classList.toggle('on', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  if (persist) {
    try {
      localStorage.setItem(APPEARANCE_KEY, next);
    } catch {
      // Ignore private mode storage errors
    }
  }
  if (state.cinema) {
    state.cinema.setAppearance(next);
  }
}

function showToast(text) {
  if (!text) return;
  els.actionToast.textContent = text;
  els.actionToast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.actionToast.hidden = true;
  }, 2400);
}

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
    themeId: normalizeThemeId(state.selectedThemeId),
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
  showToast(doneLabel);
}

function openQrModal({ title, kicker, url }) {
  if (!url) return;
  state.modalQrUrl = url;
  els.qrModalKicker.textContent = kicker || 'MY.CIFT GIFT LINK';
  els.qrModalTitle.textContent = title || 'Bitcoin Gift';
  els.qrModalSvg.innerHTML = renderQrSvg(url, { margin: 3 });
  els.qrModalUrl.textContent = url;
  if (typeof els.qrModal.showModal === 'function') {
    els.qrModal.showModal();
  }
}

function closeQrModal() {
  if (els.qrModal.open && typeof els.qrModal.close === 'function') {
    els.qrModal.close();
  }
}

/* =========================================================
   SAVED WALLETS BY DEVICE (localStorage only)
   ========================================================= */
function updateSaveButtonStates() {
  const { addrCheck } = getCreatorFormValues();
  const creatorSaved = addrCheck.valid && isWalletSavedOnDevice(addrCheck.address);
  els.btnCreatorSave.textContent = creatorSaved ? 'Saved ✓' : 'Save on Device';
  els.btnCreatorSave.classList.toggle('is-saved', creatorSaved);

  const giftAddr = state.model?.address || '';
  const giftSaved = Boolean(giftAddr) && isWalletSavedOnDevice(giftAddr);
  els.btnGiftSave.textContent = giftSaved ? 'Saved ✓' : 'Save on Device';
  els.btnGiftSave.classList.toggle('is-saved', giftSaved);
}

function renderSavedWalletsList() {
  const wallets = loadSavedWallets();
  els.savedWalletsCount.textContent = String(wallets.length);
  els.savedWalletsSection.hidden = wallets.length === 0;
  els.savedWalletsList.innerHTML = '';

  for (const w of wallets) {
    const theme = resolveTheme(w.theme, w.year);
    const card = document.createElement('div');
    card.className = 'saved-wallet-item';

    const top = document.createElement('div');
    top.className = 'saved-wallet-top';

    const nameEl = document.createElement('span');
    nameEl.className = 'saved-wallet-name';
    nameEl.textContent = w.name;

    const badge = document.createElement('span');
    badge.className = 'saved-wallet-badge';
    badge.textContent = `${theme.shortLabel} ${w.year}`;

    top.append(nameEl, badge);

    const addrEl = document.createElement('div');
    addrEl.className = 'saved-wallet-addr';
    addrEl.title = w.address;
    addrEl.textContent = formatShortAddress(w.address);

    const actions = document.createElement('div');
    actions.className = 'saved-wallet-actions';

    const btnLoad = document.createElement('button');
    btnLoad.type = 'button';
    btnLoad.className = 'saved-mini-btn primary';
    btnLoad.textContent = 'Load';
    btnLoad.addEventListener('click', () => {
      openCreatorMode({
        address: w.address,
        name: w.name,
        year: w.year,
        themeId: w.theme,
        message: w.message,
      });
      fetchAndRenderCreator();
    });

    const btnOpen = document.createElement('button');
    btnOpen.type = 'button';
    btnOpen.className = 'saved-mini-btn';
    btnOpen.textContent = 'Open';
    btnOpen.addEventListener('click', () => {
      const url = buildGiftUrl(getBaseUrl(), w);
      window.location.hash = url.split('#')[1];
    });

    const btnCopy = document.createElement('button');
    btnCopy.type = 'button';
    btnCopy.className = 'saved-mini-btn';
    btnCopy.textContent = 'Link';
    btnCopy.addEventListener('click', () => {
      const url = buildGiftUrl(getBaseUrl(), w);
      copyText(url, btnCopy, 'Copied');
    });

    const btnQr = document.createElement('button');
    btnQr.type = 'button';
    btnQr.className = 'saved-mini-btn';
    btnQr.textContent = 'QR';
    btnQr.addEventListener('click', () => {
      openQrModal({
        title: w.name,
        kicker: `M Y C ¹⁵ · ${theme.shortLabel.toUpperCase()} ${w.year} · MY.CIFT`,
        url: buildGiftUrl(getBaseUrl(), w),
      });
    });

    const btnRemove = document.createElement('button');
    btnRemove.type = 'button';
    btnRemove.className = 'saved-mini-btn remove';
    btnRemove.setAttribute('aria-label', `Remove ${w.name}`);
    btnRemove.textContent = '×';
    btnRemove.addEventListener('click', () => {
      removeWalletFromDevice(w.address);
      renderSavedWalletsList();
      updateSaveButtonStates();
    });

    actions.append(btnLoad, btnOpen, btnCopy, btnQr, btnRemove);
    card.append(top, addrEl, actions);
    els.savedWalletsList.appendChild(card);
  }
}

/* =========================================================
   THEME PICKER (Updates dynamically with Year: 2026 vs 2027)
   ========================================================= */
function renderThemePicker(year) {
  const editions = listThemesForYear(year);
  els.themePicker.innerHTML = '';

  for (const ed of editions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-card';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(ed.id === state.selectedThemeId));
    btn.dataset.themeId = ed.id;
    btn.title = `${ed.themeName} · ${ed.editionName}`;

    const dot = document.createElement('span');
    dot.className = 'theme-dot';
    dot.style.backgroundColor = (ed.palette.swatch && ed.palette.swatch[1]) || ed.palette.accent;

    const label = document.createElement('span');
    label.textContent = ed.shortLabel;

    btn.append(dot, label);
    btn.addEventListener('click', () => {
      state.selectedThemeId = ed.id;
      renderThemePicker(getSelectedCreatorYear());
      renderCreatorPlaceholder();
    });

    els.themePicker.appendChild(btn);
  }
}

/* =========================================================
   RECEIPT RENDERING (58MM THERMAL PREVIEW + PRINT SURFACE)
   ========================================================= */
function buildReceiptHtml(model, theme, giftUrl) {
  const headingHtml = theme.printHeadingLines.map(escapeHtml).join('<br>');
  const topOrnament = renderPrintOrnamentSvg(theme.printOrnament, 'top');
  const bottomOrnament = renderPrintOrnamentSvg(theme.printOrnament, 'bottom');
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
    <div class="receipt-doc" data-ornament="${escapeHtml(theme.printOrnament)}">
      ${topOrnament}

      <div class="receipt-header">
        <div class="receipt-edition-line">${escapeHtml(theme.editionLabel)}</div>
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
        <div class="receipt-house-mark">M Y C<sup>15</sup></div>
        <div class="receipt-signature">${escapeHtml(theme.signature)}</div>
      </div>

      ${bottomOrnament}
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
async function loadSnapshot(address, { force = false, onFastSnapshot } = {}) {
  if (!force && state.fetchCache.has(address)) {
    return state.fetchCache.get(address);
  }
  const promise = fetchWalletSnapshot(address, { onFastSnapshot }).catch((err) => {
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
  const { addrCheck, name, year, themeId, message } = getCreatorFormValues();
  const theme = resolveTheme(themeId, year);
  state.theme = theme;
  applyThemeToDocument(theme);

  els.activeEditionTag.textContent = `${theme.year} · ${theme.editionName}`;
  els.previewMeta.textContent = `${theme.shortLabel} ${theme.year}`;

  const sampleAddress = addrCheck.valid ? addrCheck.address : '';
  const giftUrl = sampleAddress
    ? buildGiftUrl(getBaseUrl(), { address: sampleAddress, name, year, theme: theme.id, message })
    : '';

  if (giftUrl) {
    els.shareBox.hidden = false;
    els.shareUrlOutput.value = giftUrl;
    els.creatorQrWrap.innerHTML = renderQrSvg(giftUrl, { margin: 2 });
  } else {
    els.shareBox.hidden = true;
    els.shareUrlOutput.value = '';
    els.creatorQrWrap.innerHTML = '';
  }

  if (state.model && sampleAddress && state.model.address === sampleAddress) {
    const updated = { ...state.model, name, year, message };
    updateReceiptSurfaces(updated, theme, giftUrl);
    updateSaveButtonStates();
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
  updateSaveButtonStates();
}

async function fetchAndRenderCreator({ force = false } = {}) {
  const { addrCheck, address, name, year, themeId, message } = getCreatorFormValues();
  if (!addrCheck.valid) {
    els.addressHint.textContent = addrCheck.error;
    els.addressHint.classList.add('error');
    setBanner(els.creatorStatus, addrCheck.error, 'status-error');
    els.inputAddress.focus();
    return false;
  }

  els.addressHint.textContent = 'Public address only';
  els.addressHint.classList.remove('error');

  const theme = resolveTheme(themeId, year);
  state.theme = theme;
  applyThemeToDocument(theme);

  els.btnFetchPreview.disabled = true;
  els.btnCreatorPrint.disabled = true;
  setBanner(els.creatorStatus, 'กำลังดึงยอดคงเหลือและกราฟราคาจากบล็อกเชน...');

  const seq = ++state.loadSeq;
  const applyCreatorSnap = (snap, isFinal) => {
    if (seq !== state.loadSeq || state.mode !== 'creator') return;
    const giftUrl = buildGiftUrl(getBaseUrl(), { address, name, year, theme: theme.id, message });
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
    els.creatorQrWrap.innerHTML = renderQrSvg(giftUrl, { margin: 2 });

    if (!isFinal) {
      setBanner(
        els.creatorStatus,
        `ยอดคงเหลือ ${model.totalBalanceBtcFormatted} BTC (${model.totalUsdFormatted}) · กำลังอัปเดตกราฟ…`,
      );
    } else if (snap.warnings.length > 0) {
      setBanner(els.creatorStatus, `โหลดสำเร็จ (${snap.warnings.join(' · ')})`, 'status-warn');
    } else {
      setBanner(
        els.creatorStatus,
        `พร้อมพิมพ์แล้ว · ยอดคงเหลือ ${model.totalBalanceBtcFormatted} BTC (${model.totalUsdFormatted})`,
      );
    }
  };

  try {
    const snap = await loadSnapshot(address, {
      force,
      onFastSnapshot: (fastSnap) => applyCreatorSnap(fastSnap, false),
    });
    applyCreatorSnap(snap, true);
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

function populateVault(model, theme, warnings = [], giftUrl = '') {
  els.vaultHeadline.textContent = theme.cinematicHeadline;
  els.vaultYearDisplay.textContent = theme.cinematicYear;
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
  const resolvedUrl = giftUrl || buildGiftUrl(getBaseUrl(), {
    address: model.address,
    name: model.name,
    year: theme.year,
    theme: theme.id,
    message: model.message,
  });
  els.vaultQrWrap.innerHTML = model.address ? renderQrSvg(resolvedUrl, { margin: 2 }) : '';
  els.btnViewMempool.href = `https://mempool.space/address/${encodeURIComponent(model.address)}`;
  const tier = resolveGiftTier(model);
  els.vaultTxCount.textContent = model.recentActivity.length > 0
    ? `TIER ${tier.roman} · ${tier.name.toUpperCase()} · ${model.recentActivity.length} LATEST`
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

function setSealPhase(phase, statusText) {
  const isSyncing = phase === 'syncing';
  const isReady = phase === 'ready';
  const isIgniting = phase === 'igniting';

  state.sealCharging = isSyncing;
  state.sealReady = isReady;

  els.sealCard.classList.toggle('is-syncing', isSyncing);
  els.sealCard.classList.toggle('is-armed', isReady);
  els.sealCard.classList.toggle('is-opening', isIgniting);

  els.btnUnseal.classList.toggle('is-syncing', isSyncing);
  els.btnUnseal.classList.toggle('is-ready', isReady);
  els.btnUnseal.classList.toggle('is-igniting', isIgniting);

  els.btnUnseal.disabled = !isReady;
  els.btnUnseal.setAttribute('aria-busy', String(isSyncing));
  els.sealCtaLabel.textContent = isSyncing
    ? 'Verifying on-chain…'
    : (isIgniting ? 'Unlocking…' : 'Open Gift');
  if (statusText !== undefined) {
    els.sealSyncStatus.textContent = statusText;
  }
  if (state.cinema && state.mode === 'gift') {
    if (isSyncing) state.cinema.setState('syncing');
    else if (isReady) {
      state.cinema.setState('armed');
      state.audio.playArmChime();
    }
  }
}

async function revealVault({ skipAnimation = false } = {}) {
  if (state.unsealed && !skipAnimation) return;
  if (!skipAnimation && !state.sealReady) return;
  state.unsealed = true;
  els.btnSkipIntro.hidden = true;

  const reduceMotion = skipAnimation || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cinema = !reduceMotion ? ensureCinemaEngine() : state.cinema;

  const showVaultNow = () => {
    els.sealStage.hidden = true;
    els.vaultStage.hidden = false;
    els.vaultStage.classList.remove('revealed');
    void els.vaultStage.offsetWidth;
    els.vaultStage.classList.add('revealed');
    if (state.model) {
      animateBtcCounter(state.model.totalBalanceSats, reduceMotion ? 0 : 1950);
    } else {
      els.vaultBtcAmount.textContent = '…';
    }
  };

  if (!reduceMotion && cinema && cinema.supported) {
    const tier = resolveGiftTier(state.model);
    setSealPhase('igniting', 'Unlocking gift…');
    state.audio.playOpenCinema(state.theme.id, tier);
    cinema.playOpenSequence({
      tier,
      onStageChange: (stage) => updateTierHud(stage),
      onRevealStart: () => {
        hideTierHud();
        showVaultNow();
      },
    });
    return;
  }

  // Fallback path (Skip clicked, reduced motion, or non-WebGL browser)
  hideTierHud({ immediate: true });
  if (skipAnimation) state.audio.stopAll(0.22);
  if (cinema) cinema.setState('settled');
  const veil = els.lightVeil;
  if (!reduceMotion) {
    const tier = resolveGiftTier(state.model);
    setSealPhase('igniting', 'Unlocking gift…');
    state.audio.playOpenCinema(state.theme.id, tier);
    if (state.particleBurstFn) state.particleBurstFn();
    await new Promise((r) => setTimeout(r, 340));
    veil.classList.add('active');
    requestAnimationFrame(() => veil.classList.add('ignite'));
    await new Promise((r) => setTimeout(r, 380));
  }
  showVaultNow();
  if (!reduceMotion) {
    veil.classList.add('open');
    setTimeout(() => veil.classList.remove('active', 'ignite', 'open'), 1050);
  }
}

async function openGiftMode(params) {
  state.mode = 'gift';
  state.unsealed = false;
  state.model = null;

  const theme = resolveTheme(params.theme, params.year);
  state.selectedThemeId = theme.id;
  state.theme = theme;
  applyThemeToDocument(theme);
  document.title = `${params.name} · ${theme.themeName} ${theme.year} — my.cift`;

  els.creatorView.hidden = true;
  els.giftView.hidden = false;
  els.sealStage.hidden = false;
  els.vaultStage.hidden = true;
  els.btnSkipIntro.hidden = false;

  const cinema = ensureCinemaEngine();
  state.audio.preload();
  if (cinema) {
    cinema.setTheme(theme.id, theme.year);
    cinema.setAppearance(state.appearance);
    cinema.bindSlotElement(els.seal3dSlot);
    cinema.resize();
  }

  els.sealKicker.textContent = theme.editionLabel;
  els.sealYear.textContent = theme.cinematicYear;
  els.sealRecipient.textContent = params.name;
  els.sealSymbol.textContent = theme.sealSymbol;

  if (params.message) {
    els.sealMessage.hidden = false;
    els.sealMessage.textContent = `“${params.message}”`;
  } else {
    els.sealMessage.hidden = true;
  }

  const addrCheck = validateBitcoinAddress(params.address);
  if (!addrCheck.valid) {
    setSealPhase('ready', addrCheck.error);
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
    theme: theme.id,
    message: params.message,
  });

  // Lock the medallion while syncing & hold a brief suspenseful beat before arming.
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const startedAt = performance.now();
  const minSuspenseMs = reduceMotion ? 0 : 1100;
  setSealPhase('syncing', 'Connecting to Bitcoin network');
  setBanner(els.giftErrorBanner, '');
  setBanner(els.giftWarningBanner, '');

  const seq = ++state.loadSeq;
  let armed = false;

  const armSeal = async (readyMessage = 'Verified · Tap to open') => {
    if (armed) return;
    armed = true;
    const waitMs = Math.max(0, minSuspenseMs - (performance.now() - startedAt));
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }
    if (seq !== state.loadSeq || state.mode !== 'gift' || state.unsealed) return;
    setSealPhase('ready', readyMessage);
    if (!reduceMotion && state.particleBurstFn) {
      state.particleBurstFn({ gentle: true });
    }
  };

  const applyGiftSnap = (snap, animateIfOpen) => {
    if (seq !== state.loadSeq || state.mode !== 'gift') return;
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
    const hadModel = Boolean(state.model);
    populateVault(model, theme, snap.warnings, giftUrl);
    updateReceiptSurfaces(model, theme, giftUrl);
    updateSaveButtonStates();
    state.audio.preload(resolveGiftTier(model).level);
    armSeal('Verified · Tap to open');
    if (state.unsealed && animateIfOpen && !hadModel) {
      animateBtcCounter(model.totalBalanceSats, 1100);
    } else if (state.unsealed) {
      els.vaultBtcAmount.textContent = model.totalBalanceBtcFormatted;
    }
  };

  try {
    const snap = await loadSnapshot(addrCheck.address, {
      onFastSnapshot: (fastSnap) => applyGiftSnap(fastSnap, true),
    });
    applyGiftSnap(snap, true);
  } catch (err) {
    if (seq !== state.loadSeq || state.mode !== 'gift') return;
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
    populateVault(fallback, theme, [], giftUrl);
    updateReceiptSurfaces(fallback, theme, giftUrl);
    updateSaveButtonStates();
    armSeal('Tap to open (offline)');
    setBanner(els.giftErrorBanner, err.message || 'ไม่สามารถดึงข้อมูลบล็อกเชนได้', 'status-error');
  }
}

function openCreatorMode(prefill = null) {
  state.mode = 'creator';
  hideTierHud({ immediate: true });
  state.audio.stopAll(0.2);
  if (state.cinema) state.cinema.setState('hidden');
  document.title = 'my.cift';
  els.giftView.hidden = true;
  els.creatorView.hidden = false;

  if (prefill) {
    if (prefill.address) els.inputAddress.value = prefill.address;
    if (prefill.name) els.inputName.value = prefill.name;
    if (prefill.message !== undefined) els.inputMessage.value = prefill.message;
    if (prefill.themeId) state.selectedThemeId = normalizeThemeId(prefill.themeId);
    if (prefill.year) {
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
  }
  renderThemePicker(getSelectedCreatorYear());
  renderSavedWalletsList();
  renderCreatorPlaceholder();
}

function routeFromLocation() {
  closeQrModal();
  const params = parseGiftParams(window.location.hash, window.location.search);
  if (params.hasGift) {
    openGiftMode(params);
  } else {
    openCreatorMode();
  }
}

/* =========================================================
   MULTI-STYLE AMBIENT CANVAS (gold-dust, snow, embers, confetti, stars)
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

  const count = Math.min(34, Math.max(18, Math.floor(width / 42)));
  for (let i = 0; i < count; i++) {
    motes.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.9 + Math.random() * 2.1,
      speed: 0.25 + Math.random() * 0.55,
      drift: (Math.random() - 0.5) * 0.35,
      alpha: 0.18 + Math.random() * 0.48,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.06,
      angle: Math.random() * Math.PI * 2,
      toneIdx: i % 3,
    });
  }

  state.particleBurstFn = ({ gentle = false } = {}) => {
    const cx = width / 2;
    const cy = height / 2;
    const style = state.theme.particleStyle;
    const burstCount = gentle ? 24 : (style === 'confetti' ? 68 : 48);
    for (let i = 0; i < burstCount; i++) {
      const angle = (Math.PI * 2 * i) / burstCount + (Math.random() - 0.5) * 0.3;
      const speed = gentle ? (1.4 + Math.random() * 2.6) : (2.4 + Math.random() * 6.4);
      sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (style === 'confetti' && !gentle ? 2.2 : 0),
        r: gentle ? (1.1 + Math.random() * 1.8) : (1.4 + Math.random() * 2.8),
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.22,
        life: 1,
        isRibbon: style === 'confetti' && !gentle,
        toneIdx: i % 3,
      });
    }
  };

  function frame(ts) {
    if (!document.hidden) {
      ctx.clearRect(0, 0, width, height);
      // Let the WebGL2 3D GPU particle engine own the Gift viewport without redundant 2D dots
      if (state.mode === 'gift' && state.cinema?.supported) {
        requestAnimationFrame(frame);
        return;
      }
      const style = state.theme.particleStyle || 'gold-dust';
      const isDark = state.appearance === 'dark';
      const rgb = isDark
        ? (state.theme.palette.particleRgb || '242, 206, 114')
        : (style === 'snow' ? '255, 255, 255' : '168, 135, 74');
      const swatch = isDark
        ? (state.theme.palette.swatch || ['#e6cf9e', '#d8bc82', '#ffffff'])
        : ['#b8954f', '#22394a', '#a9866f'];

      const cx = width / 2;
      const cy = height / 2;
      for (const m of motes) {
        if (state.sealCharging) {
          // Subtle inward magnetic pull toward the charging medallion
          const dx = cx - m.x;
          const dy = cy - m.y;
          const dist = Math.hypot(dx, dy) || 1;
          m.x += (dx / dist) * 0.85;
          m.y += (dy / dist) * 0.85;
          if (dist < 42) {
            const edgeAngle = Math.random() * Math.PI * 2;
            const radius = Math.max(width, height) * 0.52;
            m.x = cx + Math.cos(edgeAngle) * radius;
            m.y = cy + Math.sin(edgeAngle) * radius;
          }
        } else if (style === 'snow') {
          m.y += m.speed * 0.9;
          m.x += Math.sin(ts * 0.001 + m.phase) * 0.45;
        } else if (style === 'confetti') {
          m.y += m.speed * 0.75;
          m.x += Math.sin(ts * 0.0015 + m.phase) * 0.5;
          m.angle += m.spin;
        } else if (style === 'stars') {
          m.y -= m.speed * 0.12;
          m.x += m.drift * 0.15;
        } else if (style === 'embers') {
          m.y -= m.speed * 1.15;
          m.x += Math.sin(ts * 0.002 + m.phase) * 0.5;
        } else {
          m.y -= m.speed * 0.52;
          m.x += m.drift + Math.sin(ts * 0.0006 + m.phase) * 0.16;
        }

        if (m.y < -14) { m.y = height + 14; m.x = Math.random() * width; }
        if (m.y > height + 14) { m.y = -14; m.x = Math.random() * width; }
        if (m.x < -14) m.x = width + 14;
        if (m.x > width + 14) m.x = -14;

        const twinkle = 0.6 + 0.4 * Math.sin(ts * 0.002 + m.phase);
        const alpha = m.alpha * twinkle;

        if (style === 'confetti') {
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.rotate(m.angle);
          ctx.globalAlpha = alpha * 0.85;
          ctx.fillStyle = swatch[m.toneIdx % 2];
          ctx.fillRect(-m.r * 1.4, -m.r * 0.65, m.r * 2.8, m.r * 1.3);
          ctx.restore();
        } else if (style === 'stars' && m.r > 2.2) {
          ctx.save();
          ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(m.x - m.r * 2, m.y);
          ctx.lineTo(m.x + m.r * 2, m.y);
          ctx.moveTo(m.x, m.y - m.r * 2);
          ctx.lineTo(m.x, m.y + m.r * 2);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
          ctx.fill();
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.96;
        s.vy = s.vy * 0.96 + (s.isRibbon ? 0.09 : 0);
        s.angle += s.spin;
        s.life -= 0.017;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        if (s.isRibbon) {
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(s.angle);
          ctx.globalAlpha = s.life * 0.95;
          ctx.fillStyle = swatch[s.toneIdx % 2];
          ctx.fillRect(-s.r * 1.6, -s.r * 0.7, s.r * 3.2, s.r * 1.4);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * s.life, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(s.life * 0.92).toFixed(3)})`;
          ctx.fill();
        }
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
  for (const input of [els.inputAddress, els.inputName, els.inputMessage]) {
    input.addEventListener('input', renderCreatorPlaceholder);
  }

  els.inputCustomYear.addEventListener('input', () => {
    renderThemePicker(getSelectedCreatorYear());
    renderCreatorPlaceholder();
  });

  els.inputYear.addEventListener('change', () => {
    els.customYearField.hidden = els.inputYear.value !== 'custom';
    renderThemePicker(getSelectedCreatorYear());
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
    const { addrCheck, address, name, year, themeId, message } = getCreatorFormValues();
    if (!addrCheck.valid) {
      setBanner(els.creatorStatus, addrCheck.error, 'status-error');
      els.inputAddress.focus();
      return;
    }
    const url = buildGiftUrl(getBaseUrl(), { address, name, year, theme: themeId, message });
    window.location.hash = url.split('#')[1];
  });

  const handleCopyCreatorLink = () => {
    const { addrCheck, address, name, year, themeId, message } = getCreatorFormValues();
    if (!addrCheck.valid) {
      setBanner(els.creatorStatus, addrCheck.error, 'status-error');
      els.inputAddress.focus();
      return;
    }
    const url = buildGiftUrl(getBaseUrl(), { address, name, year, theme: themeId, message });
    els.shareBox.hidden = false;
    els.shareUrlOutput.value = url;
    copyText(url, els.btnCopyLink, 'คัดลอกลิงก์แล้ว!');
  };

  els.btnCopyLink.addEventListener('click', handleCopyCreatorLink);
  els.btnCopyLinkInline.addEventListener('click', () => {
    copyText(els.shareUrlOutput.value, els.btnCopyLinkInline, 'Copied');
  });

  els.btnCreatorQr.addEventListener('click', () => {
    const { addrCheck, name, year, themeId } = getCreatorFormValues();
    if (!addrCheck.valid || !els.shareUrlOutput.value) return;
    const theme = resolveTheme(themeId, year);
    openQrModal({
      title: name,
      kicker: `M Y C ¹⁵ · ${theme.shortLabel.toUpperCase()} ${year} · MY.CIFT`,
      url: els.shareUrlOutput.value,
    });
  });

  els.btnVaultQr.addEventListener('click', () => {
    if (!state.giftUrl || !state.model) return;
    openQrModal({
      title: state.model.name,
      kicker: `M Y C ¹⁵ · ${state.theme.shortLabel.toUpperCase()} ${state.theme.year} · MY.CIFT`,
      url: state.giftUrl,
    });
  });

  els.btnQrModalCopy.addEventListener('click', () => {
    copyText(state.modalQrUrl, els.btnQrModalCopy, 'Copied Gift Link!');
  });
  els.btnQrModalClose.addEventListener('click', closeQrModal);
  els.btnQrModalDone.addEventListener('click', closeQrModal);
  els.qrModal.addEventListener('click', (e) => {
    if (e.target === els.qrModal) closeQrModal();
  });

  els.btnCreatorSave.addEventListener('click', () => {
    const { addrCheck, address, name, year, themeId, message } = getCreatorFormValues();
    if (!addrCheck.valid) {
      setBanner(els.creatorStatus, addrCheck.error, 'status-error');
      els.inputAddress.focus();
      return;
    }
    const res = saveWalletToDevice({ address, name, year, theme: themeId, message });
    if (!res.ok) {
      setBanner(els.creatorStatus, res.error, 'status-error');
      return;
    }
    renderSavedWalletsList();
    updateSaveButtonStates();
    showToast(`บันทึก "${res.saved.name}" ไว้บนเครื่องนี้แล้ว`);
    setBanner(els.creatorStatus, `บันทึก "${res.saved.name}" ไว้บนเครื่องนี้แล้ว (localStorage)`);
  });

  for (const btn of document.querySelectorAll('[data-set-appearance]')) {
    btn.addEventListener('click', () => applyAppearance(btn.dataset.setAppearance));
  }

  els.btnUnseal.addEventListener('click', () => revealVault({ skipAnimation: false }));
  els.seal3dSlot.addEventListener('click', () => {
    if (state.sealReady) revealVault({ skipAnimation: false });
  });
  els.btnSoundToggle.addEventListener('click', () => {
    state.audio.setMuted(!state.audio.isMuted());
    updateSoundToggleUi();
    showToast(state.audio.isMuted() ? 'Sound muted' : 'Cinematic sound enabled');
  });
  els.btnSkipIntro.addEventListener('click', () => revealVault({ skipAnimation: true }));
  els.btnCutsceneSkip?.addEventListener('click', () => revealVault({ skipAnimation: true }));
  els.btnGiftPrint.addEventListener('click', triggerPrint);
  els.btnGiftSave.addEventListener('click', () => {
    if (!state.model?.address) return;
    const res = saveWalletToDevice({
      address: state.model.address,
      name: state.model.name,
      year: state.theme.year,
      theme: state.theme.id,
      message: state.model.message,
    });
    if (!res.ok) {
      setBanner(els.giftWarningBanner, res.error, 'status-warn');
      return;
    }
    renderSavedWalletsList();
    updateSaveButtonStates();
    showToast('Saved wallet to this device');
    const prev = els.btnGiftSave.textContent;
    els.btnGiftSave.textContent = 'Saved on This Device ✓';
    setTimeout(() => {
      if (els.btnGiftSave.textContent === 'Saved on This Device ✓') {
        els.btnGiftSave.textContent = prev;
      }
      updateSaveButtonStates();
    }, 1800);
  });
  els.btnCopyAddress.addEventListener('click', () => {
    if (state.model) copyText(state.model.address, els.btnCopyAddress, 'Address Copied');
  });
  els.btnCopyGiftUrl.addEventListener('click', () => {
    copyText(state.giftUrl || window.location.href, els.btnCopyGiftUrl, 'Link Copied');
  });
  els.btnReplay.addEventListener('click', () => {
    state.unsealed = false;
    hideTierHud({ immediate: true });
    state.audio.stopAll(0.18);
    els.vaultStage.hidden = true;
    els.sealStage.hidden = false;
    els.btnSkipIntro.hidden = false;
    setSealPhase('syncing', 'Connecting to Bitcoin network');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => {
      if (state.mode === 'gift' && !state.unsealed) {
        setSealPhase('ready', 'Verified · Tap to open');
        if (!reduceMotion && state.particleBurstFn) state.particleBurstFn({ gentle: true });
      }
    }, reduceMotion ? 0 : 900);
  });
  els.btnGotoCreator.addEventListener('click', () => {
    const prefill = state.model
      ? {
          address: state.model.address,
          name: state.model.name,
          year: state.model.year,
          themeId: state.theme.id,
          message: state.model.message,
        }
      : { themeId: state.theme.id, year: state.theme.year };
    history.pushState(null, '', getBaseUrl());
    openCreatorMode(prefill);
  });

  window.addEventListener('hashchange', routeFromLocation);
  window.addEventListener('popstate', routeFromLocation);
  window.addEventListener('beforeprint', syncPrintPageSize);
  window.addEventListener('storage', () => {
    applyAppearance(getSavedAppearance(), { persist: false });
    renderSavedWalletsList();
    updateSaveButtonStates();
  });
}

applyAppearance(getSavedAppearance(), { persist: false });
updateSoundToggleUi();
initAmbientCanvas();
bindEvents();
routeFromLocation();
