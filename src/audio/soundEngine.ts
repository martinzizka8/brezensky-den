// Čistě syntetizovaný Web Audio sound engine pro "Březenský den"
// Žádné externí MP3 soubory, plně bezpečné vůči SSR a blokaci autoplay.

type AudioCtx = AudioContext;

class SoundEngine {
  private ctx: AudioCtx | null = null;
  private muted = false;
  private stepToggle = false;
  private ambienceTimer: number | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceRunning = false;

  private getContext(): AudioCtx | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return null;
        this.ctx = new Ctx();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopAmbience();
    }
    if (this.ambienceGain && this.ctx) {
      try {
        this.ambienceGain.gain.setTargetAtTime(muted ? 0 : 0.035, this.ctx.currentTime, 0.15);
      } catch {
        // ignore
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0,
    freqEnd?: number,
  ): void {
    if (this.muted) return;
    try {
      const ctx = this.getContext();
      if (!ctx || ctx.state === 'suspended') return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignore
    }
  }

  private playNoise(duration: number, volume = 0.04, filterFreq = 1200, filterType: BiquadFilterType = 'bandpass', delay = 0): void {
    if (this.muted) return;
    try {
      const ctx = this.getContext();
      if (!ctx || ctx.state === 'suspended') return;
      const sampleRate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(sampleRate * duration));
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = filterFreq;
      filter.Q.value = 1.1;

      const gain = ctx.createGain();
      const now = ctx.currentTime + delay;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.02);
    } catch {
      // ignore
    }
  }

  public playStep(): void {
    if (this.muted) return;
    this.stepToggle = !this.stepToggle;
    const base = this.stepToggle ? 540 : 620;
    this.playNoise(0.055, 0.018, base, 'bandpass');
    this.playTone(this.stepToggle ? 115 : 132, 0.045, 'triangle', 0.012, 0, 75);
  }

  // Klasický dvoutónový cyklistický zvonek "cink-cink!"
  public playBell(): void {
    if (this.muted) return;
    const strikes = [0, 0.14];
    for (const d of strikes) {
      this.playTone(1568, 0.42, 'sine', 0.075, d); // G6
      this.playTone(3136, 0.28, 'sine', 0.045, d); // G7 overtone
      this.playTone(2349, 0.22, 'triangle', 0.025, d); // metallic partial
    }
  }

  // Vřelá historická houkačka Hurvínka M131
  public playTrainHorn(): void {
    if (this.muted) return;
    // Krátké zahoukání "hú-húú!"
    this.playTone(392, 0.26, 'sawtooth', 0.032, 0, 386);
    this.playTone(494, 0.26, 'triangle', 0.042, 0, 488);
    this.playTone(392, 0.56, 'sawtooth', 0.034, 0.34, 382);
    this.playTone(494, 0.56, 'triangle', 0.045, 0.34, 482);
    // Jemný závan vzduchu
    this.playNoise(0.45, 0.016, 1800, 'highpass', 0.34);
  }

  // Typická česká třítónová znělka obecního rozhlasu "try-li-linka" + jemné prasknutí reproduktoru
  public playRadioChime(): void {
    if (this.muted) return;
    // Jemné cvaknutí / šum starého amplionu
    this.playNoise(0.18, 0.022, 2400, 'bandpass', 0);
    this.playTone(659.25, 0.34, 'triangle', 0.08, 0.06); // E5
    this.playTone(783.99, 0.34, 'triangle', 0.08, 0.29); // G5
    this.playTone(1046.5, 0.62, 'triangle', 0.085, 0.52); // C6
    this.playTone(1318.5, 0.52, 'sine', 0.035, 0.52); // shimmer
    this.playNoise(0.35, 0.012, 1900, 'bandpass', 0.85);
  }

  public playBeep(ok: boolean): void {
    if (this.muted) return;
    if (ok) {
      this.playTone(740, 0.11, 'sine', 0.07, 0);
      this.playTone(988, 0.18, 'sine', 0.075, 0.09);
    } else {
      this.playTone(230, 0.14, 'sawtooth', 0.04, 0, 190);
      this.playTone(185, 0.22, 'triangle', 0.055, 0.12, 145);
    }
  }

  public playSplash(): void {
    if (this.muted) return;
    this.playNoise(0.32, 0.065, 950, 'bandpass', 0);
    this.playNoise(0.24, 0.035, 2200, 'highpass', 0.04);
    this.playTone(320, 0.18, 'sine', 0.025, 0.02, 130);
  }

  public playKick(): void {
    if (this.muted) return;
    this.playTone(160, 0.13, 'sine', 0.11, 0, 48);
    this.playNoise(0.06, 0.05, 680, 'lowpass', 0);
  }

  public playGoal(): void {
    if (this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.55 : 0.18, 'triangle', 0.08, idx * 0.11);
    });
    // Krátký jemný potlesk / jásot publika
    this.playNoise(0.6, 0.035, 1400, 'bandpass', 0.25);
  }

  public playSave(): void {
    if (this.muted) return;
    this.playTone(280, 0.16, 'triangle', 0.065, 0, 160);
    this.playNoise(0.11, 0.04, 520, 'bandpass', 0.02);
  }

  public playQuestDone(): void {
    if (this.muted) return;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      this.playTone(f, 0.38, 'triangle', 0.075, i * 0.085);
      this.playTone(f * 2, 0.24, 'sine', 0.028, i * 0.085);
    });
  }

  public playCollect(): void {
    if (this.muted) return;
    this.playTone(880, 0.14, 'sine', 0.07, 0);
    this.playTone(1318.5, 0.26, 'sine', 0.075, 0.085);
    this.playTone(1760, 0.22, 'triangle', 0.035, 0.15);
  }

  public playClick(): void {
    if (this.muted) return;
    this.playTone(760, 0.045, 'triangle', 0.04, 0, 520);
  }

  private playBirdChirp(): void {
    if (this.muted) return;
    const base = 2400 + Math.random() * 1400;
    const chirps = Math.random() > 0.45 ? 2 : 1;
    for (let i = 0; i < chirps; i++) {
      const d = i * (0.14 + Math.random() * 0.08);
      const up = Math.random() > 0.35;
      this.playTone(base, 0.095, 'sine', 0.014, d, up ? base * 1.28 : base * 0.78);
    }
  }

  public startAmbience(): void {
    if (typeof window === 'undefined' || this.ambienceRunning || this.muted) return;
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      this.ambienceRunning = true;
      if (!this.ambienceGain) {
        this.ambienceGain = ctx.createGain();
        this.ambienceGain.gain.value = 0.035;
        this.ambienceGain.connect(ctx.destination);
      }

      const schedule = () => {
        if (!this.ambienceRunning) return;
        this.playBirdChirp();
        const nextMs = 3400 + Math.random() * 4800;
        this.ambienceTimer = window.setTimeout(schedule, nextMs);
      };
      this.ambienceTimer = window.setTimeout(schedule, 1500);
    } catch {
      this.ambienceRunning = false;
    }
  }

  public stopAmbience(): void {
    this.ambienceRunning = false;
    if (this.ambienceTimer !== null && typeof window !== 'undefined') {
      try {
        window.clearTimeout(this.ambienceTimer);
      } catch {
        // ignore
      }
      this.ambienceTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
