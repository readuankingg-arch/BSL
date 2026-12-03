import { VehicleKind } from './types';

/**
 * 100% procedural Web Audio API synthesizer for BLS.
 * Includes continuous engine/rolling sound for CNG, Bus, and Rickshaw!
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastStepTime = 0;
  private lastSpokeTick = 0;

  // Continuous engine audio nodes
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  // Continuous rain ambience nodes
  private rainSource: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopVehicleEngine();
      this.stopRainAmbience();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensureContext();
  }

  /**
   * Continuous engine / rolling hum for CNG, Bus, Rickshaw, Metro, or Train!
   */
  updateVehicleEngine(kind: VehicleKind | 'metro' | 'train' | null, speedRatio: number, dt: number) {
    if (this.muted || !kind) {
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    const absSpeed = Math.min(1.2, Math.abs(speedRatio));

    // Cycle rickshaw uses rhythmic pedal/chain tick instead of motor rumble
    if (kind === 'rickshaw') {
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
      }
      if (absSpeed > 0.08) {
        const nowMs = performance.now();
        const interval = Math.max(95, 290 - absSpeed * 180);
        if (nowMs - this.lastSpokeTick >= interval) {
          this.lastSpokeTick = nowMs;
          const now = ctx.currentTime;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(240 + absSpeed * 90, now);
          osc.frequency.exponentialRampToValueAtTime(110, now + 0.035);
          gain.gain.setValueAtTime(0.025 + absSpeed * 0.02, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.045);
        }
      }
      return;
    }

    // Lazily create continuous motor oscillator + lowpass filter
    if (!this.engineOsc || !this.engineGain || !this.engineFilter) {
      this.engineOsc = ctx.createOscillator();
      this.engineFilter = ctx.createBiquadFilter();
      this.engineGain = ctx.createGain();

      this.engineOsc.type = 'sawtooth';
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 260;
      this.engineGain.gain.value = 0.0001;

      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(ctx.destination);
      this.engineOsc.start();
    }

    const now = ctx.currentTime;
    const flutter = Math.sin(now * 28) * (kind === 'cng' ? 4.5 : 1.5);

    if (kind === 'cng') {
      // Iconic Dhaka CNG 2-stroke putt-putt hum
      const freq = 58 + absSpeed * 82 + flutter;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
      this.engineFilter.frequency.setTargetAtTime(280 + absSpeed * 380, now, 0.06);
      this.engineGain.gain.setTargetAtTime(0.028 + absSpeed * 0.038, now, 0.08);
    } else if (kind === 'bus') {
      // Heavy diesel bus rumble
      const freq = 36 + absSpeed * 46 + flutter;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.07);
      this.engineFilter.frequency.setTargetAtTime(160 + absSpeed * 220, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.036 + absSpeed * 0.044, now, 0.08);
    } else if (kind === 'microbus') {
      // Dhaka Hiace/Noah microbus petrol van hum
      const freq = 66 + absSpeed * 72 + flutter * 0.6;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(240 + absSpeed * 320, now, 0.07);
      this.engineGain.gain.setTargetAtTime(0.026 + absSpeed * 0.036, now, 0.08);
    } else if (kind === 'metro') {
      // Electric MRT-6 traction hum
      const freq = 90 + absSpeed * 120;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.08);
      this.engineFilter.frequency.setTargetAtTime(340 + absSpeed * 420, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.018 + absSpeed * 0.03, now, 0.08);
    } else if (kind === 'train') {
      // Heavy Bangladesh Railway diesel-electric locomotive chug & rail hum
      const chug = Math.sin(now * (7 + absSpeed * 9)) * 4;
      const freq = 42 + absSpeed * 38 + chug;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.08);
      this.engineFilter.frequency.setTargetAtTime(190 + absSpeed * 260, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.03 + absSpeed * 0.04, now, 0.08);
    }
    void dt;
  }

  stopVehicleEngine() {
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
    }
  }

  updateRainAmbience(intensity: number) {
    if (this.muted || intensity <= 0.02) {
      this.stopRainAmbience();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.rainSource || !this.rainGain || !this.rainFilter) {
      const bufSize = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.65;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.rainSource = src;
      this.rainFilter = filter;
      this.rainGain = gain;
    }

    this.rainGain.gain.setTargetAtTime(0.045 * Math.min(1, intensity), ctx.currentTime, 0.2);
  }

  stopRainAmbience() {
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
    }
  }

  playTap() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.055);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playJump() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.12);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playLand() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.08);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playFootstep(sprint: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    const interval = sprint ? 250 : 390;
    if (nowMs - this.lastStepTime < interval) return;
    this.lastStepTime = nowMs;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 95 + Math.random() * 25;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.05);
    gain.gain.setValueAtTime(sprint ? 0.065 : 0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playCoin() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [660, 880, 1175];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  playRickshawBell() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.11].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + offset;
      osc.frequency.setValueAtTime(1720, t);
      osc.frequency.exponentialRampToValueAtTime(1440, t + 0.09);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.11);
    });
  }

  playHorn(isBus = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = isBus ? [195, 248] : [340, 430];
    freqs.forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(isBus ? 0.06 : 0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    });
  }

  playMetroChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  playTrainHorn() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [165, 207, 262].forEach((freq) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.08);
      gain.gain.setValueAtTime(0.05, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.75);
    });
  }

  playJetFlyby() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 1.4;
    const bufSize = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + dur);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playSmash() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);

    const bufferSize = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.12, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  playWhistle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2650, now);
    lfo.frequency.setValueAtTime(36, now);
    lfoGain.gain.setValueAtTime(120, now);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.03);
    gain.gain.setValueAtTime(0.08, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.35);
    lfo.stop(now + 0.35);
  }

  playPurchase() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }
}

export const soundEngine = new SoundEngine();
