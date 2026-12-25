/**
 * Studio-Mastered Symphonic Gacha Cutscene Audio Engine (Web Audio API + CC0 Orchestral Stems).
 * Preloads 7 real studio-recorded CC0 orchestral/cinema stems (concert harp glissando,
 * celestial choir pad, crystal chimes, Hollywood tension riser, metallic gong sub-boom,
 * angelic choir chord, and full symphonic brass/strings/timpani finale) and schedules them
 * sample-accurately to the Genshin-paced tier reveal — with breathless impact-frame silence
 * and clean fade-out on Skip or Mute.
 */

const SOUND_KEY = 'my.cift.sound';
const AUDIO_VERSION = '20261225f';

export const AUDIO_STEMS = {
  skyChoir: `./assets/audio/sky_choir.mp3?v=${AUDIO_VERSION}`,
  chimeSpark: `./assets/audio/chime_spark.mp3?v=${AUDIO_VERSION}`,
  harpGold: `./assets/audio/harp_gold.mp3?v=${AUDIO_VERSION}`,
  riserEpic: `./assets/audio/riser_epic.mp3?v=${AUDIO_VERSION}`,
  impactBoom: `./assets/audio/impact_boom.mp3?v=${AUDIO_VERSION}`,
  revealChoir: `./assets/audio/reveal_choir.mp3?v=${AUDIO_VERSION}`,
  revealOrchestra: `./assets/audio/reveal_orchestra.mp3?v=${AUDIO_VERSION}`,
};

export class CinemaAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = this._loadMuted();
    this.rawBytes = new Map();
    this.buffers = new Map();
    this.preloadPromise = null;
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
      this.stopAll(0.15);
    }
  }

  isMuted() {
    return this.muted;
  }

  /**
   * Quietly fetches the compressed CC0 orchestral stems into memory while the user
   * waits during on-chain sync so playback begins with zero latency on click.
   */
  preload() {
    if (this.preloadPromise) return this.preloadPromise;
    if (typeof fetch !== 'function') return Promise.resolve();

    this.preloadPromise = Promise.allSettled(
      Object.entries(AUDIO_STEMS).map(async ([key, url]) => {
        if (this.rawBytes.has(key)) return;
        const res = await fetch(url);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        this.rawBytes.set(key, arr);
        if (this.ctx) {
          await this._decodeStem(key);
        }
      }),
    );
    return this.preloadPromise;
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

  async _decodeStem(key) {
    if (!this.ctx) return null;
    if (this.buffers.has(key)) return this.buffers.get(key);
    const bytes = this.rawBytes.get(key);
    if (!bytes) return null;
    try {
      // Slice creates a copy so decodeAudioData never detaches cached bytes
      const decoded = await this.ctx.decodeAudioData(bytes.slice(0));
      this.buffers.set(key, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  async _ensureDecodedAll() {
    await this.preload();
    await Promise.allSettled(
      Object.keys(AUDIO_STEMS).map((key) => this._decodeStem(key)),
    );
  }

  stopAll(fadeSec = 0.25) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const entry of this.activeSources) {
      try {
        entry.gain.gain.cancelScheduledValues(now);
        entry.gain.gain.setValueAtTime(Math.max(0.0001, entry.gain.gain.value), now);
        entry.gain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        entry.src.stop(now + fadeSec + 0.04);
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();
  }

  _scheduleStem(key, {
    startAt,
    gain = 1.0,
    rate = 1.0,
    fadeIn = 0.04,
    cutAt = null,
    cutFade = 0.16,
  }) {
    const ctx = this.ctx;
    const buf = this.buffers.get(key);
    if (!ctx || !buf || !this.masterGain) return;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;

    const g = ctx.createGain();
    const safeStart = Math.max(ctx.currentTime, startAt);
    g.gain.setValueAtTime(0.0001, safeStart);
    g.gain.linearRampToValueAtTime(gain, safeStart + Math.max(0.01, fadeIn));

    if (cutAt !== null && cutAt > safeStart) {
      const fadeStart = Math.max(safeStart + 0.02, cutAt - cutFade);
      g.gain.setValueAtTime(gain, fadeStart);
      g.gain.exponentialRampToValueAtTime(0.0001, cutAt);
    }

    src.connect(g);
    g.connect(this.masterGain);

    const entry = { src, gain: g };
    this.activeSources.add(entry);
    src.onended = () => this.activeSources.delete(entry);

    src.start(safeStart);
    if (cutAt !== null && cutAt > safeStart) {
      src.stop(cutAt + 0.05);
    }
  }

  playArmChime() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    if (this.buffers.has('chimeSpark')) {
      this._scheduleStem('chimeSpark', { startAt: this.ctx.currentTime, gain: 0.32, rate: 1.18, fadeIn: 0.02 });
    }
  }

  /**
   * Sample-accurately scores the slow Genshin-style gacha cutscene with real CC0 orchestral stems.
   */
  async playOpenCinema(themeId = 'newyear', tier = null) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    this.stopAll(0.12);
    const callStarted = performance.now();
    await this._ensureDecodedAll();
    if (this.muted || !this.ctx) return;

    // Compensate for any ms spent decoding on first play so audio stays dead-locked to visuals!
    const decodeLagSec = Math.min(0.45, (performance.now() - callStarted) / 1000);
    const level = Math.max(1, Math.min(5, Number(tier?.level) || 1));
    const buildDur = Math.max(1.0, (Number(tier?.buildDuration) || 3.2) - decodeLagSec);
    const impactDur = Number(tier?.impactDuration ?? tier?.singularityBeat) || 0;
    const ruptureOffset = Math.max(buildDur, (Number(tier?.ruptureAt) || (buildDur + impactDur)) - decodeLagSec);
    const stages = Array.isArray(tier?.stages) && tier.stages.length > 0
      ? tier.stages
      : [{ level: 1, startAt: 0, endAt: buildDur }];

    const t0 = ctx.currentTime + 0.015;
    const silenceCutAt = impactDur > 0 ? t0 + buildDur + 0.05 : t0 + ruptureOffset + 0.12;
    const ruptureAt = t0 + ruptureOffset;

    // 1. Ethereal Genshin Wishing-Sky Celestial Choir Pad drifting across Act I & II
    this._scheduleStem('skyChoir', {
      startAt: t0,
      gain: 0.78,
      fadeIn: 0.65,
      cutAt: silenceCutAt,
      cutFade: impactDur > 0 ? 0.14 : 0.45,
    });

    // 2. Stage-by-stage musical escalation:
    //    - Stage 1 (Sapphire): Soft crystal wish chime
    //    - Stage 2 (Amethyst): Brighter pitched crystal chime (+2st)
    //    - Stage 3 (5★ GOLD!): REAL ACOUSTIC CONCERT HARP GLISSANDO UP!
    //    - Stage 4 (Solar): Shimmering high crystal chime (+5st)
    //    - Stage 5 (6★ Celestial!): High sparkling concert harp glissando (+4st)!
    stages.forEach((stage, idx) => {
      const stageAt = t0 + Math.max(0, stage.startAt - decodeLagSec);
      if (idx === 0) {
        this._scheduleStem('chimeSpark', { startAt: stageAt, gain: 0.62, rate: 1.0, fadeIn: 0.02 });
      } else if (idx === 1) {
        this._scheduleStem('chimeSpark', { startAt: stageAt, gain: 0.76, rate: 1.122, fadeIn: 0.02 });
      } else if (idx === 2) {
        // Iconic 5-Star Gold Concert Harp Sweep!
        this._scheduleStem('harpGold', {
          startAt: stageAt,
          gain: 0.96,
          rate: 1.0,
          fadeIn: 0.04,
          cutAt: silenceCutAt,
          cutFade: 0.16,
        });
      } else if (idx === 3) {
        this._scheduleStem('chimeSpark', { startAt: stageAt, gain: 0.85, rate: 1.335, fadeIn: 0.02 });
      } else if (idx >= 4) {
        // 6-Star Celestial Radiant Harp Lift!
        this._scheduleStem('harpGold', {
          startAt: stageAt,
          gain: 0.95,
          rate: 1.26,
          fadeIn: 0.05,
          cutAt: silenceCutAt,
          cutFade: 0.14,
        });
      }
    });

    // 3. Hollywood Cinematic Tension Riser timed to crest RIGHT into the Impact Frame!
    if (level >= 2) {
      const riserDur = 4.4;
      const riserStart = Math.max(t0 + 0.4, (t0 + buildDur) - riserDur);
      this._scheduleStem('riserEpic', {
        startAt: riserStart,
        gain: 0.48 + level * 0.11,
        fadeIn: 0.85,
        cutAt: silenceCutAt,
        cutFade: impactDur > 0 ? 0.12 : 0.25,
      });
    }

    // 4. GRAND DETONATION IMPACT (locked dead-on after the breathless silence beat!)
    this._scheduleStem('impactBoom', {
      startAt: ruptureAt,
      gain: level === 1 ? 0.52 : (level === 2 ? 0.78 : (level === 3 ? 0.98 : 1.15)),
      fadeIn: 0.01,
    });

    // 5. Lush Symphonic Reveal Finale scaled dramatically by Tier!
    if (level <= 2) {
      this._scheduleStem('revealChoir', {
        startAt: ruptureAt + 0.04,
        gain: level === 1 ? 0.88 : 1.02,
        rate: level === 2 ? 1.06 : 1.0,
        fadeIn: 0.08,
      });
    } else {
      // Tier III 5★ Gold, Tier IV Sovereign, Tier V Celestial -> FULL SYMPHONIC ORCHESTRA + CHOIR!
      this._scheduleStem('revealOrchestra', {
        startAt: ruptureAt + 0.02,
        gain: level === 3 ? 0.95 : (level === 4 ? 1.06 : 1.16),
        fadeIn: 0.04,
      });
      if (level >= 4) {
        this._scheduleStem('revealChoir', {
          startAt: ruptureAt + 0.18,
          gain: level === 4 ? 0.36 : 0.48,
          fadeIn: 0.2,
        });
      }
    }
  }
}
