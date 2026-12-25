/**
 * Procedural Tiered Luxury Cinematic Sound Engine (Web Audio API — zero audio assets).
 * Accumulates ascending harmonic bells, stacked sub-bass steps, and Swiss tumbler ticks
 * across every unlocked Tier stage (1..5), adds a breathless singularity vacuum beat on
 * Tier 4/5, and culminates in a tier-scaled sub-drop + cathedral harmonic symphony.
 */

const SOUND_KEY = 'my.cift.sound';

// Theme-specific luxury harmonic voicings (Hz)
const THEME_CHORDS = {
  newyear: [261.63, 392.0, 587.33, 659.25, 987.77],   // C Lydian Maj9 (Champagne)
  christmas: [293.66, 440.0, 659.25, 739.99, 880.0],  // D Major9 (Celestial Winter)
  lunar: [261.63, 392.0, 440.0, 587.33, 659.25],      // C Imperial Pentatonic
  birthday: [349.23, 523.25, 659.25, 783.99, 880.0],  // F Major9 (Sparkling Celebration)
  archival: [220.0, 329.63, 493.88, 659.25, 880.0],   // A Open Fifths (Architectural Vault)
};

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
      this.reverb = this._createReverb(this.ctx, 2.6, 2.3);
      const reverbGain = this.ctx.createGain();
      reverbGain.gain.value = 0.46;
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
   * Plays a cumulative multi-stage cinematic buildup & rupture scaled by `tier`.
   */
  playOpenCinema(themeId = 'newyear', tier = null) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const level = Math.max(1, Math.min(5, Number(tier?.level) || 1));
    const power = Number(tier?.power) || 0.7;
    const buildDur = Number(tier?.buildDuration) || 0.9;
    const singularityBeat = Number(tier?.singularityBeat) || 0;
    const ruptureOffset = Number(tier?.ruptureAt) || (buildDur + singularityBeat);
    const stages = Array.isArray(tier?.stages) && tier.stages.length > 0
      ? tier.stages
      : [{ level: 1, startAt: 0, endAt: buildDur }];

    const chord = THEME_CHORDS[themeId] || THEME_CHORDS.newyear;
    const t0 = ctx.currentTime + 0.01;
    const buildEnd = t0 + buildDur;
    const ruptureAt = t0 + ruptureOffset;

    // 1. Continuous velvet sub-bass riser climbing across ALL buildup stages
    const riserOsc = ctx.createOscillator();
    const riserGain = ctx.createGain();
    const riserFilter = ctx.createBiquadFilter();
    riserOsc.type = level >= 3 ? 'sawtooth' : 'triangle';
    riserOsc.frequency.setValueAtTime(44, t0);
    riserOsc.frequency.exponentialRampToValueAtTime(98 + level * 14, buildEnd);
    riserFilter.type = 'lowpass';
    riserFilter.frequency.setValueAtTime(120, t0);
    riserFilter.frequency.exponentialRampToValueAtTime(420 + level * 210, buildEnd);
    riserGain.gain.setValueAtTime(0.001, t0);
    riserGain.gain.linearRampToValueAtTime(0.14 + level * 0.025, buildEnd - 0.04);
    // Drop smoothly into breathless vacuum if Tier 4/5 has a singularity beat!
    riserGain.gain.exponentialRampToValueAtTime(0.0008, singularityBeat > 0 ? buildEnd + 0.06 : ruptureAt + 0.04);
    riserOsc.connect(riserFilter);
    riserFilter.connect(riserGain);
    riserGain.connect(ctx.destination);
    riserOsc.start(t0);
    riserOsc.stop(ruptureAt + 0.08);

    // 2. Cumulative stage-by-stage escalation chimes + accelerating tumbler clicks!
    stages.forEach((stage, idx) => {
      const stageStart = t0 + stage.startAt;
      const stageSpan = Math.max(0.2, stage.endAt - stage.startAt);
      const noteFreq = chord[idx % chord.length];

      // Ascending harmonic chime announcing each tier step unlocked
      this._playBellTone(ctx, noteFreq * 2, stageStart, 0.055 + idx * 0.012, 0.85 + idx * 0.16);
      if (idx >= 2) {
        // Stack fifth/octave brilliance on upper tiers (Crown, Sovereign, Celestial)
        this._playBellTone(ctx, noteFreq * 3, stageStart + 0.028, 0.032 + idx * 0.006, 0.95);
      }

      // Warm ascending bass pulse step
      const pulseOsc = ctx.createOscillator();
      const pulseGain = ctx.createGain();
      pulseOsc.type = 'sine';
      pulseOsc.frequency.setValueAtTime(55 * Math.pow(1.12, idx), stageStart);
      pulseGain.gain.setValueAtTime(0.001, stageStart);
      pulseGain.gain.linearRampToValueAtTime(0.09 + idx * 0.022, stageStart + 0.03);
      pulseGain.gain.exponentialRampToValueAtTime(0.001, stageStart + Math.min(stageSpan, 0.55));
      pulseOsc.connect(pulseGain);
      pulseGain.connect(ctx.destination);
      pulseOsc.start(stageStart);
      pulseOsc.stop(stageStart + 0.6);

      // Accelerating watch-tumbler ticks inside each stage
      const tickCount = 3 + idx;
      for (let k = 0; k < tickCount; k++) {
        const frac = (k + 0.4) / tickCount;
        const tickAt = stageStart + stageSpan * Math.pow(frac, 1.25);
        this._playTick(ctx, tickAt, 1300 + idx * 320 + k * 140, 0.032 + idx * 0.007);
      }
    });

    // 3. Airy tension swell leading up to buildEnd (then vacuum drop if singularity beat!)
    this._playNoiseSwell(ctx, t0, buildEnd, 0.09 + level * 0.022, singularityBeat > 0 ? 0.06 : 0.45);

    // 4. RUPTURE IMPACT: Tier-scaled cinematic sub-drop (light pop on Tier 1 -> IMAX drop on Tier 5!)
    const dropOsc = ctx.createOscillator();
    const dropGain = ctx.createGain();
    dropOsc.type = 'sine';
    dropOsc.frequency.setValueAtTime(115 + level * 12, ruptureAt);
    dropOsc.frequency.exponentialRampToValueAtTime(Math.max(24, 42 - level * 3.5), ruptureAt + 0.7 + level * 0.14);
    dropGain.gain.setValueAtTime(0.001, ruptureAt);
    dropGain.gain.linearRampToValueAtTime(Math.min(0.46, 0.22 + power * 0.14), ruptureAt + 0.022);
    dropGain.gain.exponentialRampToValueAtTime(0.0008, ruptureAt + 0.95 + level * 0.24);
    dropOsc.connect(dropGain);
    dropGain.connect(ctx.destination);
    dropOsc.start(ruptureAt);
    dropOsc.stop(ruptureAt + 1.15 + level * 0.25);

    // 5. Lush theme-tuned chord bloom scaled in voices, octaves, and cathedral sustain
    const voiceCount = Math.min(chord.length, 2 + level);
    const sustain = 1.65 + level * 0.36;
    for (let i = 0; i < voiceCount; i++) {
      const freq = chord[i];
      this._playBellTone(ctx, freq, ruptureAt + i * 0.028, (0.062 + level * 0.008) / (1 + i * 0.16), sustain);
      if (level >= 2 && i >= 1) {
        this._playBellTone(ctx, freq * 2, ruptureAt + 0.05 + i * 0.035, 0.022 + level * 0.005, sustain * 0.85);
      }
      if (level >= 4 && i >= 2) {
        // Sovereign & Celestial upper cathedral shimmer
        this._playBellTone(ctx, freq * 4, ruptureAt + 0.11 + i * 0.045, 0.012 + (level - 3) * 0.004, sustain * 0.72);
      }
    }

    // Warm brass/choir low-octave pad on Crown / Sovereign / Celestial ruptures
    if (level >= 3) {
      const padOsc = ctx.createOscillator();
      const padFilter = ctx.createBiquadFilter();
      const padGain = ctx.createGain();
      padOsc.type = 'sawtooth';
      padOsc.frequency.setValueAtTime(chord[0] * 0.5, ruptureAt);
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(280 + level * 140, ruptureAt);
      padFilter.frequency.exponentialRampToValueAtTime(160, ruptureAt + sustain);
      padGain.gain.setValueAtTime(0.001, ruptureAt);
      padGain.gain.linearRampToValueAtTime(0.06 + (level - 2) * 0.022, ruptureAt + 0.18);
      padGain.gain.exponentialRampToValueAtTime(0.0006, ruptureAt + sustain + 0.35);
      padOsc.connect(padFilter);
      padFilter.connect(padGain);
      padGain.connect(ctx.destination);
      if (this.reverb) padGain.connect(this.reverb);
      padOsc.start(ruptureAt);
      padOsc.stop(ruptureAt + sustain + 0.45);
    }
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
    bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(380, start);
    bp.frequency.exponentialRampToValueAtTime(3600, peak);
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
    g.gain.linearRampToValueAtTime(amp, at + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0005, at + decaySec);
    osc.connect(g);
    g.connect(ctx.destination);
    if (this.reverb) g.connect(this.reverb);
    osc.start(at);
    osc.stop(at + decaySec + 0.05);
  }
}
