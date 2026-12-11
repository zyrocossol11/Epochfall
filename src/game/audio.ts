import type { PowerUpId } from './types';

class SynthAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private musicEnabled = true;
  private sfxEnabled = true;
  private musicVolume = 0.28;
  private sfxVolume = 0.55;
  private mode: 'calm' | 'battle' | 'boss' = 'calm';
  private paused = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.applyGains();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private applyGains() {
    if (!this.ctx || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.musicEnabled && !this.paused ? this.musicVolume * 0.22 : 0, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled && !this.paused ? this.sfxVolume * 0.35 : 0, now, 0.02);
  }

  unlock() {
    this.ensureContext();
    this.startMusicLoop();
  }

  configure(opts: { musicEnabled: boolean; musicVolume: number; sfxEnabled: boolean; sfxVolume: number }) {
    this.musicEnabled = opts.musicEnabled;
    this.musicVolume = opts.musicVolume;
    this.sfxEnabled = opts.sfxEnabled;
    this.sfxVolume = opts.sfxVolume;
    this.applyGains();
    if (this.musicEnabled && !this.paused && this.ctx) {
      this.startMusicLoop();
    }
  }

  setMode(mode: 'calm' | 'battle' | 'boss') {
    if (this.mode === mode) return;
    this.mode = mode;
    this.stepIdx = 0;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
      this.startMusicLoop();
    }
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    this.applyGains();
  }

  private startMusicLoop() {
    if (typeof window === 'undefined' || this.musicTimer !== null || !this.musicEnabled) return;
    const tempoMs = this.mode === 'boss' ? 230 : this.mode === 'battle' ? 300 : 560;
    const calmScale = [220, 261.63, 293.66, 329.63, 392, 329.63, 293.66, 261.63];
    const battleScale = [146.83, 174.61, 220, 174.61, 164.81, 196, 220, 261.63];
    const bossScale = [110, 116.54, 146.83, 164.81, 110, 130.81, 146.83, 103.83];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || this.paused || !this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      const seq = this.mode === 'boss' ? bossScale : this.mode === 'battle' ? battleScale : calmScale;
      const freq = seq[this.stepIdx % seq.length];
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = this.mode === 'calm' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);

      const dur = this.mode === 'calm' ? 0.46 : 0.18;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(this.mode === 'calm' ? 0.45 : 0.28, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(env);
      env.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);

      // Subtle bass pulse on downbeats
      if (this.stepIdx % 4 === 0) {
        const bass = this.ctx.createOscillator();
        const bEnv = this.ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(freq * 0.5, now);
        bEnv.gain.setValueAtTime(0.0001, now);
        bEnv.gain.linearRampToValueAtTime(0.55, now + 0.015);
        bEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur * 1.4);
        bass.connect(bEnv);
        bEnv.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + dur * 1.45);
      }

      this.stepIdx = (this.stepIdx + 1) % 64;
    }, tempoMs);
  }

  private playTone(freq: number, endFreq: number, dur: number, type: OscillatorType, gainAmt = 0.5, delay = 0) {
    if (!this.sfxEnabled || this.paused) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    const jitter = 0.94 + Math.random() * 0.12;
    osc.frequency.setValueAtTime(freq * jitter, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq * jitter), t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gainAmt, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playGather(crit: boolean) {
    this.playTone(crit ? 580 : 390, crit ? 880 : 520, crit ? 0.14 : 0.08, 'triangle', crit ? 0.65 : 0.4);
  }

  playBuild() {
    this.playTone(210, 140, 0.09, 'square', 0.3);
    this.playTone(320, 420, 0.11, 'triangle', 0.35, 0.05);
  }

  playTech() {
    this.playTone(392, 392, 0.12, 'triangle', 0.42, 0);
    this.playTone(493.88, 493.88, 0.12, 'triangle', 0.42, 0.09);
    this.playTone(587.33, 783.99, 0.24, 'triangle', 0.5, 0.18);
  }

  playTelegraph() {
    this.playTone(220, 440, 0.28, 'sawtooth', 0.32);
  }

  playBlock() {
    this.playTone(520, 260, 0.14, 'square', 0.45);
    this.playTone(760, 1020, 0.18, 'triangle', 0.45, 0.05);
  }

  playHitPlayer() {
    this.playTone(150, 58, 0.22, 'sawtooth', 0.55);
  }

  playPowerUp(id: PowerUpId) {
    if (id === 'shieldWall') this.playTone(260, 390, 0.18, 'square', 0.35);
    else if (id === 'artillery') this.playTone(180, 52, 0.32, 'sawtooth', 0.65);
    else if (id === 'apothecaryField') {
      this.playTone(440, 660, 0.18, 'sine', 0.45);
      this.playTone(554, 880, 0.22, 'sine', 0.4, 0.08);
    } else if (id === 'warHorn') {
      this.playTone(196, 293.66, 0.34, 'sawtooth', 0.42);
    } else {
      this.playTone(330, 990, 0.36, 'triangle', 0.6);
      this.playTone(660, 1320, 0.3, 'sine', 0.45, 0.08);
    }
  }

  playVictory() {
    [261.63, 329.63, 392, 523.25].forEach((n, i) => {
      this.playTone(n, n, 0.24, 'triangle', 0.5, i * 0.1);
    });
  }

  playDefeat() {
    [246.94, 220, 196, 146.83].forEach((n, i) => {
      this.playTone(n, n * 0.96, 0.26, 'sawtooth', 0.35, i * 0.13);
    });
  }

  dispose() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const audioEngine = new SynthAudioEngine();
