import type { PowerUpId } from './types';

class SynthAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private musicEnabled = true;
  private sfxEnabled = true;
  private musicVolume = 0.28;
  private sfxVolume = 0.55;
  private mode: 'calm' | 'battle' | 'boss' = 'calm';
  private paused = false;
  private doom = 0;
  private blizzard = false;
  private winter = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 920;

      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);

      this.initWindBed(this.ctx);
      this.applyGains();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private initWindBed(ctx: AudioContext) {
    try {
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.025 * white) / 1.025;
        lastOut = data[i];
        data[i] *= 2.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.windSource = src;
      this.windFilter = filter;
      this.windGain = gain;
    } catch {
      // Ignore noise buffer restriction
    }
  }

  private applyGains() {
    if (!this.ctx || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.musicEnabled && !this.paused ? this.musicVolume * 0.24 : 0, now, 0.12);
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled && !this.paused ? this.sfxVolume * 0.38 : 0, now, 0.02);
    if (this.musicFilter) {
      const doomDark = 1 - Math.min(0.55, (this.doom / 100) * 0.55);
      const baseCut = this.mode === 'boss' ? 1150 : this.mode === 'battle' ? 1050 : 760;
      this.musicFilter.frequency.setTargetAtTime(Math.max(260, baseCut * doomDark * (this.winter ? 0.82 : 1)), now, 0.25);
    }
    if (this.windGain && this.windFilter) {
      const windLevel = !this.musicEnabled || this.paused ? 0 : this.blizzard ? this.musicVolume * 0.16 : this.winter ? this.musicVolume * 0.06 : 0;
      this.windGain.gain.setTargetAtTime(windLevel, now, 0.35);
      this.windFilter.frequency.setTargetAtTime(this.blizzard ? 520 : 280, now, 0.4);
    }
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

  setAtmosphere(opts: { doom: number; blizzard: boolean; winter: boolean }) {
    this.doom = opts.doom;
    this.blizzard = opts.blizzard;
    this.winter = opts.winter;
    this.applyGains();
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
    this.applyGains();
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    this.applyGains();
  }

  private startMusicLoop() {
    if (typeof window === 'undefined' || this.musicTimer !== null || !this.musicEnabled) return;
    const tempoMs = this.mode === 'boss' ? 245 : this.mode === 'battle' ? 320 : 680;
    // Darker Phrygian / Aeolian medieval intervals
    const calmScale = [146.83, 164.81, 174.61, 220, 174.61, 164.81, 155.56, 146.83];
    const battleScale = [110, 116.54, 146.83, 164.81, 146.83, 130.81, 116.54, 110];
    const bossScale = [82.41, 87.31, 110, 123.47, 82.41, 98, 116.54, 77.78];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || this.paused || !this.ctx || !this.musicFilter || this.ctx.state !== 'running') return;
      const seq = this.mode === 'boss' ? bossScale : this.mode === 'battle' ? battleScale : calmScale;
      const doomShift = this.doom >= 75 ? 0.94387 : 1; // drop a semitone under high Eclipse pressure
      const freq = seq[this.stepIdx % seq.length] * doomShift;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = this.mode === 'calm' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);

      const dur = this.mode === 'calm' ? 0.62 : 0.21;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(this.mode === 'calm' ? 0.36 : 0.26, now + (this.mode === 'calm' ? 0.08 : 0.015));
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(env);
      env.connect(this.musicFilter);
      osc.start(now);
      osc.stop(now + dur + 0.03);

      // Bowed hollow-fifth drone on every 8th beat in calm, or heavy war-drum pulse in battle/boss
      if (this.mode === 'calm' && this.stepIdx % 8 === 0) {
        const root = 73.42 * doomShift;
        [root, root * 1.498].forEach((f, idx) => {
          if (!this.ctx || !this.musicFilter) return;
          const drone = this.ctx.createOscillator();
          const dEnv = this.ctx.createGain();
          drone.type = 'sawtooth';
          drone.frequency.setValueAtTime(f, now);
          dEnv.gain.setValueAtTime(0.0001, now);
          dEnv.gain.linearRampToValueAtTime(idx === 0 ? 0.24 : 0.14, now + 0.6);
          dEnv.gain.exponentialRampToValueAtTime(0.0001, now + 4.8);
          drone.connect(dEnv);
          dEnv.connect(this.musicFilter);
          drone.start(now);
          drone.stop(now + 4.9);
        });
      } else if (this.mode !== 'calm' && (this.stepIdx % 4 === 0 || (this.mode === 'boss' && this.stepIdx % 4 === 2))) {
        const drum = this.ctx.createOscillator();
        const bEnv = this.ctx.createGain();
        drum.type = 'sine';
        const isAccent = this.stepIdx % 4 === 0;
        drum.frequency.setValueAtTime(isAccent ? 102 : 84, now);
        drum.frequency.exponentialRampToValueAtTime(36, now + 0.18);
        bEnv.gain.setValueAtTime(0.0001, now);
        bEnv.gain.linearRampToValueAtTime(isAccent ? 0.72 : 0.42, now + 0.008);
        bEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        drum.connect(bEnv);
        bEnv.connect(this.musicFilter);
        drum.start(now);
        drum.stop(now + 0.25);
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
    const jitter = 0.96 + Math.random() * 0.08;
    osc.frequency.setValueAtTime(freq * jitter, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(32, endFreq * jitter), t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gainAmt, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.025);
  }

  playGather(crit: boolean) {
    this.playTone(crit ? 520 : 340, crit ? 760 : 440, crit ? 0.13 : 0.075, 'triangle', crit ? 0.58 : 0.34);
  }

  playBuild() {
    this.playTone(175, 110, 0.1, 'square', 0.28);
    this.playTone(280, 350, 0.11, 'triangle', 0.32, 0.045);
  }

  playTech() {
    this.playTone(293.66, 293.66, 0.14, 'triangle', 0.4, 0);
    this.playTone(349.23, 349.23, 0.14, 'triangle', 0.4, 0.09);
    this.playTone(440, 587.33, 0.28, 'triangle', 0.48, 0.18);
  }

  playTelegraph() {
    this.playTone(185, 392, 0.3, 'sawtooth', 0.3);
  }

  playParry() {
    // Crisp metallic Sekiro-style ringing clash
    this.playTone(1240, 980, 0.19, 'triangle', 0.68, 0);
    this.playTone(1865, 1620, 0.28, 'sine', 0.52, 0.006);
    this.playTone(620, 290, 0.1, 'square', 0.32, 0);
  }

  playGuardHit() {
    this.playTone(320, 140, 0.13, 'square', 0.42);
    this.playTone(540, 380, 0.12, 'triangle', 0.28, 0.02);
  }

  playGuardBreak() {
    this.playTone(260, 58, 0.34, 'sawtooth', 0.65);
    this.playTone(490, 120, 0.22, 'square', 0.42, 0.02);
  }

  playRiposte() {
    this.playTone(140, 42, 0.38, 'sawtooth', 0.72, 0);
    this.playTone(880, 1320, 0.26, 'triangle', 0.58, 0.04);
    this.playTone(1174.66, 1760, 0.36, 'sine', 0.48, 0.09);
  }

  playFlask() {
    this.playTone(310, 470, 0.14, 'sine', 0.38, 0);
    this.playTone(460, 680, 0.2, 'triangle', 0.36, 0.09);
  }

  playStance() {
    this.playTone(460, 610, 0.06, 'triangle', 0.28);
  }

  playRaidHorn() {
    this.playTone(98, 110, 0.55, 'sawtooth', 0.44, 0);
    this.playTone(146.83, 138.59, 0.65, 'sawtooth', 0.32, 0.08);
  }

  playBell() {
    this.playTone(392, 388, 0.9, 'sine', 0.5, 0);
    this.playTone(784, 772, 0.62, 'triangle', 0.28, 0.01);
    this.playTone(587.33, 580, 0.75, 'sine', 0.22, 0.015);
  }

  playBlock() {
    this.playGuardHit();
  }

  playHitPlayer() {
    this.playTone(135, 48, 0.24, 'sawtooth', 0.58);
  }

  playPowerUp(id: PowerUpId) {
    if (id === 'shieldWall') this.playTone(220, 330, 0.19, 'square', 0.36);
    else if (id === 'artillery') this.playTone(165, 46, 0.34, 'sawtooth', 0.65);
    else if (id === 'apothecaryField') {
      this.playTone(392, 587, 0.18, 'sine', 0.42);
      this.playTone(494, 740, 0.22, 'sine', 0.38, 0.08);
    } else if (id === 'warHorn') {
      this.playRaidHorn();
    } else {
      this.playTone(294, 880, 0.36, 'triangle', 0.56);
      this.playTone(587, 1175, 0.32, 'sine', 0.44, 0.08);
    }
  }

  playVictory() {
    [220, 261.63, 329.63, 440].forEach((n, i) => {
      this.playTone(n, n, 0.28, 'triangle', 0.48, i * 0.11);
    });
  }

  playDefeat() {
    [196, 174.61, 155.56, 110].forEach((n, i) => {
      this.playTone(n, n * 0.94, 0.34, 'sawtooth', 0.36, i * 0.15);
    });
  }

  dispose() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.windSource?.stop();
    } catch {
      // Ignore already stopped
    }
  }
}

export const audioEngine = new SynthAudioEngine();
