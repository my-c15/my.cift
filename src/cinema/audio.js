/**
 * Procedural AAA Gacha Cutscene Sound Engine (Web Audio API — zero audio assets).
 * Synthesizes hyperspace warp turbine rush, ascending rarity-mutation fanfare stingers
 * (Sapphire -> Amethyst -> iconic 5★ Gold crack-fanfare -> Solar -> 6★ Prismatic harp glissando),
 * anime hit-stop vacuum silence, and a tier-scaled IMAX sub-drop + cathedral symphony.
 */

const SOUND_KEY = 'my.cift.sound';

// Theme-specific luxury harmonic voicings (Hz)
const THEME_CHORDS = {
  newyear: [261.63, 392.0, 587.33, 659.25, 987.77],   // C Lydian Maj9
  christmas: [293.66, 440.0, 659.25, 739.99, 880.0],  // D Major9
  lunar: [261.63, 392.0, 440.0, 587.33, 659.25],      // C Imperial Pentatonic
  birthday: [349.23, 523.25, 659.25, 783.99, 880.0],  // F Major9
  archival: [220.0, 329.63, 493.88, 659.25, 880.0],   // A Open Fifths
};

// Ascending gacha rarity-up arpeggio motifs (Hz)
const RARITY_STINGERS = [
  [523.25, 783.99],                                   // Tier I   Spark (Sapphire chime)
  [587.33, 880.0, 1174.66],                           // Tier II  Aurelia (Amethyst lift)
  [783.99, 987.77, 1174.66, 1567.98],                 // Tier III Crown (5★ GOLD FANFARE!)
  [880.0, 1108.73, 1318.51, 1760.0],                  // Tier IV  Sovereign (Solar brass chime)
  [1046.5, 1318.51, 1567.98, 1975.53, 2093.0, 2637.0], // Tier V  Celestial (6★ Prismatic harp!)
];

export class CinemaAudio {
  constructor() {
    this.ctx = null;
    this.reverb = null;
    this.muted = this._loadMuted();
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
  }

  isMuted() {
    return this.muted;
  }

  _ensureContext() {
    if (this.muted) return null;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.reverb = this._createReverb(this.ctx, 2.8, 2.2);
      const reverbGain = this.ctx.createGain();
      reverbGain.gain.value = 0.48;
      this.reverb.connect(reverbGain);
      reverbGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _createReverb(ctx, duration, decay) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  playArmChime() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this._playBellTone(this.ctx, 1046.5, now, 0.08, 0.7);
    this._playBellTone(this.ctx, 1567.98, now + 0.05, 0.05, 0.9);
  }

  /**
   * Plays an AAA Gacha Cutscene score synced to rarity color-shifts, impact hit-stop, and rupture.
   */
  playOpenCinema(themeId = 'newyear', tier = null) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const level = Math.max(1, Math.min(5, Number(tier?.level) || 1));
    const power = Number(tier?.power) || 0.7;
    const buildDur = Number(tier?.buildDuration) || 1.05;
    const impactDur = Number(tier?.impactDuration ?? tier?.singularityBeat) || 0;
    const ruptureOffset = Number(tier?.ruptureAt) || (buildDur + impactDur);
    const stages = Array.isArray(tier?.stages) && tier.stages.length > 0
      ? tier.stages
      : [{ level: 1, startAt: 0, endAt: buildDur }];

    const chord = THEME_CHORDS[themeId] || THEME_CHORDS.newyear;
    const t0 = ctx.currentTime + 0.01;
    const buildEnd = t0 + buildDur;
    const ruptureAt = t0 + ruptureOffset;

    // 1. Hyperspace Warp Turbine + Sub-Bass Riser climbing across all stages
    const riserOsc = ctx.createOscillator();
    const riserGain = ctx.createGain();
    const riserFilter = ctx.createBiquadFilter();
    riserOsc.type = level >= 3 ? 'sawtooth' : 'triangle';
    riserOsc.frequency.setValueAtTime(42, t0);
    riserOsc.frequency.exponentialRampToValueAtTime(105 + level * 18, buildEnd);
    riserFilter.type = 'lowpass';
    riserFilter.frequency.setValueAtTime(130, t0);
    riserFilter.frequency.exponentialRampToValueAtTime(520 + level * 260, buildEnd);
    riserGain.gain.setValueAtTime(0.001, t0);
    riserGain.gain.linearRampToValueAtTime(0.14 + level * 0.025, buildEnd - 0.05);
    // Hard vacuum drop right on Anime Impact Frame!
    riserGain.gain.exponentialRampToValueAtTime(0.0006, impactDur > 0 ? buildEnd + 0.035 : ruptureAt + 0.04);
    riserOsc.connect(riserFilter);
    riserFilter.connect(riserGain);
    riserGain.connect(ctx.destination);
    riserOsc.start(t0);
    riserOsc.stop(ruptureAt + 0.08);

    // 2. Stage-by-stage Gacha Rarity Color-Shift Fanfares + Fake-Out Cracks!
    stages.forEach((stage, idx) => {
      const stageStart = t0 + stage.startAt;
      const stageSpan = Math.max(0.25, stage.endAt - stage.startAt);
      const stinger = RARITY_STINGERS[Math.min(RARITY_STINGERS.length - 1, idx)];

      // Crisp metallic "shing" / crystal-crack flash whenever rarity mutates upward (Stage 2+)
      if (idx >= 1) {
        this._playMutationFlash(ctx, stageStart, 1800 + idx * 550, 0.08 + idx * 0.018);
      }

      // Ascending rarity arpeggio fanfare (rapid harp glissando on Tier 5 Celestial!)
      const spacing = idx === 4 ? 0.042 : 0.052;
      stinger.forEach((freq, nIdx) => {
        this._playBellTone(
          ctx,
          freq,
          stageStart + nIdx * spacing,
          (0.055 + idx * 0.01) / (1 + nIdx * 0.14),
          0.85 + idx * 0.22,
        );
      });

      // Impact bass thump on each color mutation (huge 5-star thump on Gold Stage 3!)
      const thumpOsc = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thumpOsc.type = 'sine';
      thumpOsc.frequency.setValueAtTime(95 + idx * 14, stageStart);
      thumpOsc.frequency.exponentialRampToValueAtTime(40, stageStart + 0.32);
      thumpGain.gain.setValueAtTime(0.001, stageStart);
      thumpGain.gain.linearRampToValueAtTime(0.11 + idx * 0.032, stageStart + 0.018);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, stageStart + 0.42);
      thumpOsc.connect(thumpGain);
      thumpGain.connect(ctx.destination);
      thumpOsc.start(stageStart);
      thumpOsc.stop(stageStart + 0.46);

      // Accelerating Swiss watch-tumbler / warp ticks inside each stage
      const tickCount = 3 + idx;
      for (let k = 0; k < tickCount; k++) {
        const frac = (k + 0.42) / tickCount;
        const tickAt = stageStart + stageSpan * Math.pow(frac, 1.22);
        this._playTick(ctx, tickAt, 1400 + idx * 340 + k * 150, 0.028 + idx * 0.006);
      }
    });

    // 3. Hyperspace wind rush cutting sharply on Impact Frame
    this._playNoiseSwell(ctx, t0, buildEnd, 0.10 + level * 0.024, impactDur > 0 ? 0.035 : 0.45);

    // 4. GRAND DETONATION IMPACT: Tier-scaled cinematic sub-drop
    const dropOsc = ctx.createOscillator();
    const dropGain = ctx.createGain();
    dropOsc.type = 'sine';
    dropOsc.frequency.setValueAtTime(125 + level * 14, ruptureAt);
    dropOsc.frequency.exponentialRampToValueAtTime(Math.max(24, 42 - level * 3.6), ruptureAt + 0.78 + level * 0.16);
    dropGain.gain.setValueAtTime(0.001, ruptureAt);
    dropGain.gain.linearRampToValueAtTime(Math.min(0.48, 0.24 + power * 0.14), ruptureAt + 0.02);
    dropGain.gain.exponentialRampToValueAtTime(0.0008, ruptureAt + 1.05 + level * 0.26);
    dropOsc.connect(dropGain);
    dropGain.connect(ctx.destination);
    dropOsc.start(ruptureAt);
    dropOsc.stop(ruptureAt + 1.3 + level * 0.28);

    // 5. Grand Gacha Reveal Symphony Chord (scaled in voices, octaves, and cathedral shimmer)
    const voiceCount = Math.min(chord.length, 2 + level);
    const sustain = 1.8 + level * 0.4;
    for (let i = 0; i < voiceCount; i++) {
      const freq = chord[i];
      this._playBellTone(ctx, freq, ruptureAt + i * 0.026, (0.068 + level * 0.008) / (1 + i * 0.15), sustain);
      if (level >= 2 && i >= 1) {
        this._playBellTone(ctx, freq * 2, ruptureAt + 0.05 + i * 0.032, 0.026 + level * 0.005, sustain * 0.88);
      }
      if (level >= 4 && i >= 2) {
        this._playBellTone(ctx, freq * 4, ruptureAt + 0.10 + i * 0.04, 0.015 + (level - 3) * 0.004, sustain * 0.76);
      }
    }

    // Lush triumphant brass/choir low pad for 5★ Gold, Solar, and Celestial pulls
    if (level >= 3) {
      [0.5, 1.0].forEach((mult, idx) => {
        const padOsc = ctx.createOscillator();
        const padFilter = ctx.createBiquadFilter();
        const padGain = ctx.createGain();
        padOsc.type = 'sawtooth';
        padOsc.frequency.setValueAtTime(chord[0] * mult, ruptureAt);
        padFilter.type = 'lowpass';
        padFilter.frequency.setValueAtTime(340 + level * 160, ruptureAt);
        padFilter.frequency.exponentialRampToValueAtTime(180, ruptureAt + sustain);
        padGain.gain.setValueAtTime(0.001, ruptureAt);
        padGain.gain.linearRampToValueAtTime((0.065 + (level - 2) * 0.022) / (idx + 1), ruptureAt + 0.16);
        padGain.gain.exponentialRampToValueAtTime(0.0006, ruptureAt + sustain + 0.45);
        padOsc.connect(padFilter);
        padFilter.connect(padGain);
        padGain.connect(ctx.destination);
        if (this.reverb) padGain.connect(this.reverb);
        padOsc.start(ruptureAt);
        padOsc.stop(ruptureAt + sustain + 0.55);
      });
    }
  }

  _playMutationFlash(ctx, at, centerFreq, amp) {
    const dur = 0.24;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.Q.value = 3.2;
    hp.frequency.setValueAtTime(centerFreq, at);
    hp.frequency.exponentialRampToValueAtTime(centerFreq * 2.1, at + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(amp, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + dur);

    src.connect(hp);
    hp.connect(g);
    g.connect(ctx.destination);
    if (this.reverb) g.connect(this.reverb);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  _playTick(ctx, at, freq, amp) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, at + 0.028);
    g.gain.setValueAtTime(0.001, at);
    g.gain.linearRampToValueAtTime(amp, at + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0005, at + 0.035);
    osc.connect(g);
    g.connect(ctx.destination);
    if (this.reverb) g.connect(this.reverb);
    osc.start(at);
    osc.stop(at + 0.04);
  }

  _playNoiseSwell(ctx, start, peak, amp, tailSec = 0.45) {
    const dur = Math.max(0.15, peak - start + tailSec + 0.06);
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.0;
    bp.frequency.setValueAtTime(340, start);
    bp.frequency.exponentialRampToValueAtTime(4200, peak);
    bp.frequency.exponentialRampToValueAtTime(520, peak + tailSec);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, start);
    g.gain.exponentialRampToValueAtTime(amp, peak);
    g.gain.exponentialRampToValueAtTime(0.0005, peak + tailSec);

    src.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    if (this.reverb) g.connect(this.reverb);
    src.start(start);
    src.stop(start + dur);
  }

  _playBellTone(ctx, freq, at, amp, decaySec) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0.0005, at);
    g.gain.linearRampToValueAtTime(amp, at + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0005, at + decaySec);
    osc.connect(g);
    g.connect(ctx.destination);
    if (this.reverb) g.connect(this.reverb);
    osc.start(at);
    osc.stop(at + decaySec + 0.05);
  }
}
