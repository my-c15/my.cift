/**
 * Key-Locked E-Major Symphonic Gacha Cutscene Audio Engine (Web Audio API + CC0 Orchestral Masters).
 * Plays 1 unified, pre-mastered studio track per tier (gacha_t1..t5.mp3, locked strictly to E Major)
 * so every crystal chime, concert harp glissando, orchestral string swell, cymbal crescendo,
 * breathless silence beat, gong sub-boom, full symphony brass finale, and angelic choir
 * stays 100% in key and dead-locked to the visual shots.
 */

const SOUND_KEY = 'my.cift.sound';
const AUDIO_VERSION = '20261225g';

export const AUDIO_TRACKS = {
  arm: `./assets/audio/arm_chime.mp3?v=${AUDIO_VERSION}`,
  1: `./assets/audio/gacha_t1.mp3?v=${AUDIO_VERSION}`,
  2: `./assets/audio/gacha_t2.mp3?v=${AUDIO_VERSION}`,
  3: `./assets/audio/gacha_t3.mp3?v=${AUDIO_VERSION}`,
  4: `./assets/audio/gacha_t4.mp3?v=${AUDIO_VERSION}`,
  5: `./assets/audio/gacha_t5.mp3?v=${AUDIO_VERSION}`,
};

export class CinemaAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = this._loadMuted();
    this.rawBytes = new Map();
    this.buffers = new Map();
    this.activeSources = new Set();
  }

  _loadMuted() {
    try {
      return localStorage.getItem(SOUND_KEY) === 'muted';
    } catch {
      return false;
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    try {
      localStorage.setItem(SOUND_KEY, this.muted ? 'muted' : 'on');
    } catch {
      // Ignore private mode storage errors
    }
    if (this.muted) {
      this.stopAll(0.18);
    }
  }

  isMuted() {
    return this.muted;
  }

  async _fetchKey(key) {
    if (this.rawBytes.has(key)) return this.rawBytes.get(key);
    const url = AUDIO_TRACKS[key];
    if (!url || typeof fetch !== 'function') return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      this.rawBytes.set(key, arr);
      return arr;
    } catch {
      return null;
    }
  }

  /**
   * Quietly preloads ONLY the arm chime and the exact tier track earned by this gift
   * while on-chain verification completes (~120–210 KB total, zero wasted bandwidth!).
   */
  preload(tierLevel = null) {
    const tasks = [this._fetchKey('arm')];
    if (tierLevel && AUDIO_TRACKS[tierLevel]) {
      tasks.push(this._fetchKey(tierLevel));
    }
    return Promise.allSettled(tasks);
  }

  _ensureContext() {
    if (this.muted) return null;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.96;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  async _decodeKey(key) {
    if (!this.ctx) return null;
    if (this.buffers.has(key)) return this.buffers.get(key);
    const bytes = await this._fetchKey(key);
    if (!bytes) return null;
    try {
      const decoded = await this.ctx.decodeAudioData(bytes.slice(0));
      this.buffers.set(key, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  stopAll(fadeSec = 0.25) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const entry of this.activeSources) {
      try {
        entry.gain.gain.cancelScheduledValues(now);
        entry.gain.gain.setValueAtTime(Math.max(0.0001, entry.gain.gain.value), now);
        entry.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        entry.src.stop(now + fadeSec + 0.05);
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();
  }

  _playBuffer(buf, { offsetSec = 0, gain = 1.0, fadeIn = 0.02 } = {}) {
    if (!this.ctx || !buf || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const g = this.ctx.createGain();
    const now = this.ctx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.max(0.01, fadeIn));

    src.connect(g);
    g.connect(this.masterGain);

    const entry = { src, gain: g };
    this.activeSources.add(entry);
    src.onended = () => this.activeSources.delete(entry);

    const safeOffset = Math.min(Math.max(0, offsetSec), Math.max(0, buf.duration - 0.1));
    src.start(now, safeOffset);
  }

  playArmChime() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const buf = this.buffers.get('arm');
    if (buf) this._playBuffer(buf, { gain: 0.42, fadeIn: 0.015 });
  }

  async playOpenCinema(themeId = 'newyear', tier = null) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    this.stopAll(0.14);
    const level = Math.max(1, Math.min(5, Number(tier?.level) || 1));
    const started = performance.now();
    const buf = await this._decodeKey(level);
    if (this.muted || !this.ctx || !buf) return;

    // Offset playback by any decode latency so symphonic hit locks to exact visual millisecond!
    const decodeLag = Math.min(0.45, (performance.now() - started) / 1000);
    this._playBuffer(buf, { offsetSec: decodeLag, gain: 0.98, fadeIn: 0.02 });
  }
}
