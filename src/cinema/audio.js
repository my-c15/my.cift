/**
 * Procedural Luxury Cinematic Sound Engine (Web Audio API — zero audio assets).
 * Synthesizes tactile watch-tumbler ticks, warm velvet sub-bass tension riser,
 * sub-drop rupture impact, and theme-tuned harmonic chords through algorithmic stereo reverb.
 */

const SOUND_KEY = 'my.cift.sound';

// Theme-specific luxury harmonic voicings (Hz)
const THEME_CHORDS = {
  newyear: [261.63, 392.0, 587.33, 659.25, 987.77],   // C Lydian Maj9 (Majestic Champagne)
  christmas: [293.66, 440.0, 659.25, 739.99, 880.0],  // D Major9 (Celestial Winter)
  lunar: [261.63, 392.0, 440.0, 587.33, 659.25],      // C Imperial Pentatonic
  birthday: [349.23, 523.25, 659.25, 783.99, 880.0],  // F Major9 (Sparkling Celebration)
  archival: [220.0, 329.63, 493.88, 659.25],          // A Open Fifths (Architectural Vault)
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
      this.reverb = this._createReverb(this.ctx, 2.2, 2.6);
      const reverbGain = this.ctx.createGain();
      reverbGain.gain.value = 0.42;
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
   * Synchronized 2.6s cinematic sequence triggered right when the user clicks OPEN:
   *  - 0.00..0.58s: sub-bass tension riser + accelerating Swiss mechanical vault clicks
   *  - 0.58s      : deep sub-drop impact + crystalline metallic burst + lush harmonic chord
   */
  playOpenCinema(themeId = 'newyear') {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const t0 = ctx.currentTime + 0.01;
    const ruptureAt = t0 + 0.58;

    // 1. Sub-bass tension riser (0.00 -> 0.58s)
    const riserOsc = ctx.createOscillator();
    const riserGain = ctx.createGain();
    const riserFilter = ctx.createBiquadFilter();
    riserOsc.type = 'triangle';
    riserOsc.frequency.setValueAtTime(48, t0);
    riserOsc.frequency.exponentialRampToValueAtTime(118, ruptureAt);
    riserFilter.type = 'lowpass';
    riserFilter.frequency.setValueAtTime(140, t0);
    riserFilter.frequency.exponentialRampToValueAtTime(920, ruptureAt);
    riserGain.gain.setValueAtTime(0.001, t0);
    riserGain.gain.linearRampToValueAtTime(0.22, ruptureAt - 0.04);
    riserGain.gain.exponentialRampToValueAtTime(0.001, ruptureAt + 0.06);
    riserOsc.connect(riserFilter);
    riserFilter.connect(riserGain);
    riserGain.connect(ctx.destination);
    riserOsc.start(t0);
    riserOsc.stop(ruptureAt + 0.08);

    // 2. Accelerating mechanical watch-tumbler ticks (builds tangible suspense!)
    const tickTimes = [0.05, 0.17, 0.27, 0.36, 0.43, 0.49, 0.54];
    tickTimes.forEach((dt, idx) => {
      const pitch = 1400 + idx * 240;
      this._playTick(ctx, t0 + dt, pitch, 0.04 + idx * 0.008);
    });

    // 3. Filtered airy noise swell leading into rupture
    this._playNoiseSwell(ctx, t0, ruptureAt, 0.14);

    // 4. RUPTURE IMPACT at 0.58s: Velvet cinematic sub-drop (135Hz -> 34Hz)
    const dropOsc = ctx.createOscillator();
    const dropGain = ctx.createGain();
    dropOsc.type = 'sine';
    dropOsc.frequency.setValueAtTime(135, ruptureAt);
    dropOsc.frequency.exponentialRampToValueAtTime(34, ruptureAt + 0.85);
    dropGain.gain.setValueAtTime(0.001, ruptureAt);
    dropGain.gain.linearRampToValueAtTime(0.36, ruptureAt + 0.025);
    dropGain.gain.exponentialRampToValueAtTime(0.0008, ruptureAt + 1.25);
    dropOsc.connect(dropGain);
    dropGain.connect(ctx.destination);
    dropOsc.start(ruptureAt);
    dropOsc.stop(ruptureAt + 1.3);

    // 5. Lush theme-tuned crystalline chord bloom through stereo reverb
    const chord = THEME_CHORDS[themeId] || THEME_CHORDS.newyear;
    chord.forEach((freq, i) => {
      this._playBellTone(ctx, freq, ruptureAt + i * 0.032, 0.075 / (1 + i * 0.18), 2.35);
      // Warm octave shimmer on upper harmonics
      if (i >= 2) {
        this._playBellTone(ctx, freq * 2, ruptureAt + 0.06 + i * 0.04, 0.024, 1.9);
      }
    });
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

  _playNoiseSwell(ctx, start, peak, amp) {
    const dur = Math.max(0.1, peak - start + 0.5);
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(420, start);
    bp.frequency.exponentialRampToValueAtTime(3400, peak);
    bp.frequency.exponentialRampToValueAtTime(600, peak + 0.45);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, start);
    g.gain.exponentialRampToValueAtTime(amp, peak);
    g.gain.exponentialRampToValueAtTime(0.0005, peak + 0.48);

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
