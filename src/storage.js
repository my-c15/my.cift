import { validateBitcoinAddress } from './bitcoin.js';
import { DEFAULT_THEME_ID, DEFAULT_YEAR, normalizeThemeId, normalizeYear } from './themes/index.js';

export const STORAGE_KEY = 'my.cift.savedWallets.v1';
const MAX_SAVED_WALLETS = 50;

function getDefaultStorage() {
  try {
    return typeof globalThis !== 'undefined' && globalThis.localStorage ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export function formatShortAddress(address) {
  const s = String(address || '');
  if (s.length <= 16) return s;
  return `${s.slice(0, 8)}…${s.slice(-6)}`;
}

export function loadSavedWallets(storage = getDefaultStorage()) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.address === 'string' && validateBitcoinAddress(item.address).valid)
      .map((item) => ({
        address: validateBitcoinAddress(item.address).address,
        name: String(item.name || 'My Wallet').trim().slice(0, 64) || 'My Wallet',
        year: normalizeYear(item.year || DEFAULT_YEAR),
        theme: normalizeThemeId(item.theme || DEFAULT_THEME_ID),
        message: String(item.message || '').trim().slice(0, 140),
        savedAt: Number(item.savedAt) || Date.now(),
      }))
      .sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export function saveWalletToDevice(entry, storage = getDefaultStorage()) {
  const check = validateBitcoinAddress(entry?.address);
  if (!check.valid) {
    return { ok: false, error: check.error, wallets: loadSavedWallets(storage) };
  }
  if (!storage) {
    return { ok: false, error: 'เบราว์เซอร์นี้ไม่รองรับการบันทึกข้อมูลในเครื่อง', wallets: [] };
  }

  const record = {
    address: check.address,
    name: String(entry?.name || 'My Wallet').trim().slice(0, 64) || 'My Wallet',
    year: normalizeYear(entry?.year || DEFAULT_YEAR),
    theme: normalizeThemeId(entry?.theme || DEFAULT_THEME_ID),
    message: String(entry?.message || '').trim().slice(0, 140),
    savedAt: Number(entry?.savedAt) || Date.now(),
  };

  const existing = loadSavedWallets(storage).filter((w) => w.address !== record.address);
  const next = [record, ...existing].slice(0, MAX_SAVED_WALLETS);

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(next));
    return { ok: true, saved: record, wallets: next };
  } catch {
    return { ok: false, error: 'ไม่สามารถบันทึกในเครื่องได้ (อาจเปิด Private Mode หรือพื้นที่เต็ม)', wallets: existing };
  }
}

export function removeWalletFromDevice(address, storage = getDefaultStorage()) {
  const target = validateBitcoinAddress(address).address || String(address || '').trim();
  const next = loadSavedWallets(storage).filter((w) => w.address !== target);
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors on delete fallback
    }
  }
  return next;
}

export function isWalletSavedOnDevice(address, storage = getDefaultStorage()) {
  const check = validateBitcoinAddress(address);
  if (!check.valid) return false;
  return loadSavedWallets(storage).some((w) => w.address === check.address);
}
