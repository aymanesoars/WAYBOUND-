/**
 * Procedural Web Audio synthesizer & single-track music engine for WAYBOUND.
 * Enforces a global singleton active instance so two soundtracks can NEVER overlap
 * (even under React StrictMode remounts or hot reloads).
 *
 * Built-in music: ONLY one clean, melancholic C-major delayed electric-guitar
 * intro riff ("Overcast Skin (Intro)") — strictly instrumental, zero competing pads,
 * zero vocals. Players can also load their own local audio file in Settings with an
 * optional "Intro Loop Only" trim slider to loop before singing begins.
 */

// Intimate nostalgic clean-guitar opening motif in C major (frequencies in Hz, 0 = breath rest)
const INTRO_GUITAR_RIFF = [
  // Measure 1 (Cadd9 shimmer)
  329.63, 392.0, 493.88, 392.0, 293.66, 392.0, 493.88, 329.63,
  // Measure 2 (descending overcast line)
  293.66, 392.0, 493.88, 392.0, 261.63, 329.63, 392.0, 0,
  // Measure 3 (Am7 reflection)
  261.63, 329.63, 392.0, 523.25, 493.88, 392.0, 329.63, 293.66,
  // Measure 4 (Fmaj7 resolve & hold)
  261.63, 329.63, 440.0, 329.63, 246.94, 329.63, 0, 0,
];

const RIFF_STEP_MS = 320;

let activeAudioInstance: WayboundAudio | null = null;

export class WayboundAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private guitarBus: GainNode | null = null;
  private windGain: GainNode | null = null;

  private muted = false;
  private musicEnabled = true;
  private musicVolume = 0.28;
  private sfxVolume = 0.65;
  private unlocked = false;
  private paused = false;

  // Single guitar riff scheduler (never dual-layered with a second song!)
  private riffTimer = 0;
  private riffIndex = 0;

  // Optional custom local music file with optional intro-only loop cap
  private customAudioEl: HTMLAudioElement | null = null;
  private customTrackName: string | null = null;
  private customObjectUrl: string | null = null;
  private customIntroOnly = true;
  private customIntroEndSec = 32;
  private customLoopWatcher = 0;

  constructor() {
    // Guarantee only ONE WayboundAudio engine ever produces sound
    if (activeAudioInstance && activeAudioInstance !== this) {
      activeAudioInstance.dispose();
    }
    activeAudioInstance = this;
  }

  public unlock(): void {
    if (activeAudioInstance && activeAudioInstance !== this) {
      activeAudioInstance.dispose();
    }
    activeAudioInstance = this;

    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.syncCustomAudioPlayback();
      return;
    }

    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1.0;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume * 0.55;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.computeMusicGainTarget();
      this.musicGain.connect(this.masterGain);

      // Single clean warm tape-delay guitar bus (no competing pad loop!)
      this.guitarBus = this.ctx.createGain();
      this.guitarBus.gain.value = 0.92;

      const dryFilter = this.ctx.createBiquadFilter();
      dryFilter.type = 'lowpass';
      dryFilter.frequency.value = 1750;
      this.guitarBus.connect(dryFilter);
      dryFilter.connect(this.musicGain);

      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.38;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1050;
      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.32;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.36;

      this.guitarBus.connect(delay);
      delay.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delay);
      delayFilter.connect(wet);
      wet.connect(this.musicGain);

      this.startAmbientWind();
      this.unlocked = true;
      if (!this.customAudioEl) {
        this.startIntroRiffLoop();
      }
      this.syncCustomAudioPlayback();
    } catch {
      // AudioContext unavailable in restricted contexts
    }
  }

  private computeMusicGainTarget(): number {
    if (this.muted || !this.musicEnabled || this.customAudioEl) return 0;
    const pauseFactor = this.paused ? 0.35 : 1.0;
    return this.musicVolume * 0.36 * pauseFactor;
  }

  private syncGains(): void {
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.masterGain?.gain.setTargetAtTime(this.muted ? 0 : 1.0, t, 0.06);
      this.sfxGain?.gain.setTargetAtTime(this.sfxVolume * 0.55, t, 0.06);
      this.musicGain?.gain.setTargetAtTime(this.computeMusicGainTarget(), t, 0.12);
      this.windGain?.gain.setTargetAtTime(this.paused ? 0.02 : 0.055, t, 0.15);
    }
    this.syncCustomAudioPlayback();
  }

  private stopIntroRiffLoop(): void {
    if (this.riffTimer) {
      window.clearInterval(this.riffTimer);
      this.riffTimer = 0;
    }
  }

  private startIntroRiffLoop(): void {
    this.stopIntroRiffLoop();
    if (!this.ctx || !this.guitarBus || this.customAudioEl) return;

    this.riffTimer = window.setInterval(() => {
      if (!this.ctx || !this.guitarBus || this.muted || !this.musicEnabled || this.customAudioEl) return;
      if (this.ctx.state !== 'running') return;
      const freq = INTRO_GUITAR_RIFF[this.riffIndex % INTRO_GUITAR_RIFF.length];
      const stepInBar = this.riffIndex % 8;
      this.riffIndex++;
      if (freq > 0) {
        const vel = stepInBar === 0 ? 0.17 : stepInBar === 4 ? 0.14 : 0.11;
        this.playDelayedGuitarPluck(freq, vel);
      }
    }, RIFF_STEP_MS);
  }

  private syncCustomAudioPlayback(): void {
    if (!this.customAudioEl) return;
    const pauseFactor = this.paused ? 0.45 : 1.0;
    this.customAudioEl.volume =
      this.muted || !this.musicEnabled ? 0 : Math.min(1, this.musicVolume * pauseFactor);
    if (this.muted || !this.musicEnabled) {
      this.customAudioEl.pause();
    } else if (this.unlocked) {
      void this.customAudioEl.play().catch(() => {});
    }
  }

  public getCustomTrackName(): string | null {
    return this.customTrackName;
  }

  public setCustomIntroLoop(introOnly: boolean, introEndSec: number): void {
    this.customIntroOnly = introOnly;
    this.customIntroEndSec = Math.max(5, Math.min(90, introEndSec));
  }

  public loadCustomMusicFile(file: File): void {
    this.stopIntroRiffLoop();
    this.clearCustomMusic(false);
    try {
      const url = URL.createObjectURL(file);
      const audio = new Audio(url);
      audio.loop = true;
      audio.preload = 'auto';
      this.customObjectUrl = url;
      this.customAudioEl = audio;
      this.customTrackName = file.name.replace(/\.[^.]+$/, '');
      this.customLoopWatcher = window.setInterval(() => {
        if (!this.customAudioEl || !this.customIntroOnly) return;
        if (this.customAudioEl.currentTime >= this.customIntroEndSec) {
          this.customAudioEl.currentTime = 0;
        }
      }, 150);
      this.unlock();
      this.syncGains();
    } catch {
      this.clearCustomMusic(true);
    }
  }

  public clearCustomMusic(restartBuiltIn = true): void {
    if (this.customLoopWatcher) {
      window.clearInterval(this.customLoopWatcher);
      this.customLoopWatcher = 0;
    }
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.src = '';
      this.customAudioEl = null;
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    this.customTrackName = null;
    if (restartBuiltIn && this.unlocked && this.ctx) {
      this.startIntroRiffLoop();
    }
    this.syncGains();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGains();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.syncGains();
  }

  public setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    this.syncGains();
  }

  public setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    this.syncGains();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.syncGains();
  }

  private startAmbientWind(): void {
    if (!this.ctx || !this.sfxGain) return;
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 1.9;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 280;
    filter.Q.value = 0.7;

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.08;
    lfoGain.gain.value = 80;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.055;

    noise.connect(filter);
    filter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    noise.start();
  }

  /** Synthesizes a single clean, melancholic electric-guitar pluck routed through warm tape delay. */
  private playDelayedGuitarPluck(freq: number, velocity: number): void {
    if (!this.ctx || !this.guitarBus) return;
    const now = this.ctx.currentTime;

    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    oscA.type = 'triangle';
    oscB.type = 'sawtooth';
    oscA.frequency.setValueAtTime(freq, now);
    oscB.frequency.setValueAtTime(freq * 2, now);
    oscB.detune.setValueAtTime((Math.random() - 0.5) * 4, now);

    const mixB = this.ctx.createGain();
    mixB.gain.value = 0.1;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2150, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.58);
    filter.Q.value = 1.05;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(velocity, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

    oscA.connect(filter);
    oscB.connect(mixB);
    mixB.connect(filter);
    filter.connect(gain);
    gain.connect(this.guitarBus);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 1.4);
    oscB.stop(now + 1.4);
  }

  // ---- Combat & Marksmanship SFX ----

  public playBlasterShot(charged = false): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = charged ? 'sawtooth' : 'triangle';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = charged ? 2400 : 1800;
    osc.frequency.setValueAtTime(charged ? 1180 : 920, now);
    osc.frequency.exponentialRampToValueAtTime(charged ? 160 : 210, now + (charged ? 0.22 : 0.14));
    gain.gain.setValueAtTime(charged ? 0.24 : 0.17, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (charged ? 0.24 : 0.15));
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (charged ? 0.25 : 0.16));
  }

  public playCritHit(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [1046.5, 1396.91].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.035;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playTargetBeaconHit(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 987.77, 1318.5].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.1);
    });
  }

  public playRobotHit(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playRobotExplode(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const duration = 0.34;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * duration), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 1.8);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + duration);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.28, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(this.sfxGain);
    noise.start(now);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.28);
    og.gain.setValueAtTime(0.32, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playPlayerHit(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.18);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playUltimateReady(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.25);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.3);
    });
  }

  public playFootstep(surface: 'grass' | 'road' | 'wood'): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const pitchVar = 0.92 + Math.random() * 0.16;
    const duration = surface === 'wood' ? 0.065 : 0.055;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * duration), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'grass' ? 'bandpass' : 'lowpass';
    filter.frequency.value = (surface === 'wood' ? 420 : surface === 'road' ? 760 : 520) * pitchVar;
    filter.Q.value = surface === 'grass' ? 1.4 : 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(surface === 'wood' ? 0.16 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }

  public playJump(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.13);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playLand(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playDialogueTick(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 523.25].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playCollectShard(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }

  public playShrineAwaken(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx < 3 ? 'triangle' : 'sine';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 2.0);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 2.05);
    });
  }

  public playAlgorithmCast(algorithm: 'dijkstra' | 'astar' | 'greedy'): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const patterns = {
      dijkstra: [293.66, 369.99, 440, 587.33],
      astar: [392, 493.88, 587.33, 783.99],
      greedy: [523.25, 698.46, 880],
    };
    const spacing = algorithm === 'greedy' ? 0.045 : algorithm === 'astar' ? 0.065 : 0.085;
    patterns[algorithm].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = algorithm === 'greedy' ? 'triangle' : 'sine';
      const t = now + idx * spacing;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  public playExpeditionComplete(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 493.88, 587.33, 783.99, 987.77].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }

  public playHazardWarn(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.18);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playHarmonyChime(noteIndex = 0): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
    const base = scale[Math.abs(noteIndex) % scale.length];
    const now = this.ctx.currentTime;
    [base, base * 1.5, base * 2].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      const t = now + i * 0.03;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.14 : 0.06, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.2);
    });
  }

  public playLanternLaunch(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [329.63, 493.88, 659.25].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.55);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.07, t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  public dispose(): void {
    this.stopIntroRiffLoop();
    this.clearCustomMusic(false);
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.sfxGain = null;
      this.musicGain = null;
      this.guitarBus = null;
      this.windGain = null;
      this.unlocked = false;
    }
    if (activeAudioInstance === this) {
      activeAudioInstance = null;
    }
  }
}
