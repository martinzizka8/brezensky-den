// Čistě syntetizovaný Web Audio sound engine pro "Velkobřezenský den 2.0"
// Žádné externí MP3 soubory, plně bezpečné vůči SSR a blokaci autoplay.

import type { ZoneId } from '../types/game';

type AudioCtx = AudioContext;

interface ArpeggioNote {
  note: number;
  amp: number;
  dur: number;
}

interface MelodyNote {
  note: number;
  amp: number;
  dur: number;
}

interface ZoneMusicDef {
  stepMs: number;
  arpeggio: ReadonlyArray<ArpeggioNote>;
  melody: ReadonlyArray<MelodyNote | null>;
}

// Helper for crisp chord arpeggio construction (8 eighth-notes per bar)
function bar(
  bass: number,
  low: number,
  mid: number,
  high: number,
  top: number,
): ArpeggioNote[] {
  return [
    { note: bass, amp: 0.95, dur: 1.25 },
    { note: low, amp: 0.72, dur: 0.78 },
    { note: mid, amp: 0.75, dur: 0.75 },
    { note: high, amp: 0.8, dur: 0.75 },
    { note: top, amp: 0.84, dur: 0.95 },
    { note: high, amp: 0.68, dur: 0.7 },
    { note: mid, amp: 0.7, dur: 0.7 },
    { note: high, amp: 0.65, dur: 0.7 },
  ];
}

function m(note: number, dur = 0.52, amp = 0.44): MelodyNote {
  return { note, amp, dur };
}

// 2-voice warm Czech summer folk arrangements (guitar arpeggio + sparse bell/flute melody)
const ZONE_MUSIC: Record<ZoneId, ZoneMusicDef> = {
  // Sunny G major: G -> Em -> C -> D7 (~92 BPM)
  velke_brezno: {
    stepMs: Math.round((60 / 92 / 2) * 1000),
    arpeggio: [
      ...bar(98.0, 196.0, 246.94, 293.66, 392.0), // G
      ...bar(82.41, 164.81, 196.0, 246.94, 329.63), // Em
      ...bar(130.81, 196.0, 261.63, 329.63, 392.0), // C
      ...bar(146.83, 220.0, 261.63, 369.99, 440.0), // D7
    ],
    melody: [
      // Bar 1 (G)
      m(587.33, 0.55), null, m(493.88, 0.42), null, m(587.33, 0.48), null, m(783.99, 0.72, 0.48), null,
      // Bar 2 (Em)
      null, null, m(659.25, 0.52), null, m(587.33, 0.45), null, m(493.88, 0.68), null,
      // Bar 3 (C)
      m(523.25, 0.5), null, null, m(659.25, 0.48), m(783.99, 0.62, 0.46), null, m(659.25, 0.48), null,
      // Bar 4 (D7)
      m(587.33, 0.58), null, m(440.0, 0.44), null, m(587.33, 0.42), null, m(523.25, 0.62, 0.4), null,
    ],
  },
  // Lively C major: C -> Am -> F -> G7 (~101 BPM)
  valtirov: {
    stepMs: Math.round((60 / 101 / 2) * 1000),
    arpeggio: [
      ...bar(130.81, 196.0, 261.63, 329.63, 392.0), // C
      ...bar(110.0, 164.81, 220.0, 261.63, 329.63), // Am
      ...bar(87.31, 174.61, 220.0, 261.63, 349.23), // F
      ...bar(98.0, 146.83, 174.61, 246.94, 293.66), // G7
    ],
    melody: [
      // Bar 1 (C)
      m(523.25, 0.42), null, m(659.25, 0.42), m(783.99, 0.56, 0.46), null, m(659.25, 0.4), null, null,
      // Bar 2 (Am)
      m(880.0, 0.56, 0.45), null, m(783.99, 0.36), m(659.25, 0.44), null, null, m(523.25, 0.62), null,
      // Bar 3 (F)
      m(698.46, 0.46), null, m(659.25, 0.36), m(587.33, 0.48), null, m(523.25, 0.44), m(698.46, 0.56, 0.45), null,
      // Bar 4 (G7)
      m(783.99, 0.58, 0.46), null, null, m(698.46, 0.38), m(587.33, 0.44), null, m(493.88, 0.62, 0.4), null,
    ],
  },
  // Breezy D major: D -> Bm -> G -> A7 (~96 BPM)
  povrly: {
    stepMs: Math.round((60 / 96 / 2) * 1000),
    arpeggio: [
      ...bar(146.83, 220.0, 293.66, 369.99, 440.0), // D
      ...bar(123.47, 185.0, 246.94, 293.66, 369.99), // Bm
      ...bar(98.0, 196.0, 246.94, 293.66, 392.0), // G
      ...bar(110.0, 164.81, 196.0, 277.18, 329.63), // A7
    ],
    melody: [
      // Bar 1 (D)
      null, m(587.33, 0.48), null, m(739.99, 0.58, 0.46), null, null, m(880.0, 0.7, 0.45), null,
      // Bar 2 (Bm)
      m(739.99, 0.55), null, null, m(659.25, 0.44), m(587.33, 0.6), null, null, null,
      // Bar 3 (G)
      m(783.99, 0.52, 0.46), null, m(987.77, 0.64, 0.4), null, m(783.99, 0.46), null, m(587.33, 0.56), null,
      // Bar 4 (A7)
      null, m(659.25, 0.52), null, m(554.37, 0.44), m(659.25, 0.5), null, m(739.99, 0.62, 0.4), null,
    ],
  },
  // Cozy F major: F -> Dm -> Bb -> C7 (~84 BPM)
  zubrnice: {
    stepMs: Math.round((60 / 84 / 2) * 1000),
    arpeggio: [
      ...bar(87.31, 174.61, 220.0, 261.63, 349.23), // F
      ...bar(146.83, 220.0, 293.66, 349.23, 440.0), // Dm
      ...bar(116.54, 174.61, 233.08, 293.66, 349.23), // Bb
      ...bar(130.81, 196.0, 233.08, 329.63, 392.0), // C7
    ],
    melody: [
      // Bar 1 (F)
      m(523.25, 0.68, 0.42), null, null, m(440.0, 0.58, 0.4), m(523.25, 0.52, 0.42), null, m(698.46, 0.82, 0.44), null,
      // Bar 2 (Dm)
      null, null, m(587.33, 0.66, 0.42), null, m(523.25, 0.52, 0.38), null, m(440.0, 0.78, 0.4), null,
      // Bar 3 (Bb)
      m(466.16, 0.62, 0.42), null, m(587.33, 0.62, 0.44), null, null, m(523.25, 0.48, 0.4), m(466.16, 0.68, 0.4), null,
      // Bar 4 (C7)
      m(523.25, 0.72, 0.42), null, null, m(440.0, 0.5), m(392.0, 0.68, 0.38), null, null, null,
    ],
  },
};

const COIN_PENTATONIC = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
] as const;

class SoundEngine {
  private ctx: AudioCtx | null = null;
  private muted = false;
  private stepToggle = false;
  private ambienceTimer: number | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceRunning = false;
  private musicEnabled = false;
  private musicTimer: number | null = null;
  private musicGain: GainNode | null = null;
  private musicStep = 0;
  private currentZone: ZoneId = 'velke_brezno';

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
        void ctx.resume().then(() => {
          if (this.musicEnabled && !this.muted && this.musicTimer === null) {
            this.startMusicLoop();
          }
        }).catch(() => {});
      } else if (this.musicEnabled && !this.muted && this.musicTimer === null) {
        this.startMusicLoop();
      }
    } catch {
      // ignore
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopAmbience();
      this.stopMusicLoop();
    } else if (this.musicEnabled) {
      this.startMusicLoop();
    }
    if (this.ambienceGain && this.ctx) {
      try {
        this.ambienceGain.gain.setTargetAtTime(muted ? 0 : 0.035, this.ctx.currentTime, 0.15);
      } catch {
        // ignore
      }
    }
    if (this.musicGain && this.ctx) {
      try {
        this.musicGain.gain.setTargetAtTime(muted || !this.musicEnabled ? 0 : 0.022, this.ctx.currentTime, 0.25);
      } catch {
        // ignore
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (enabled && !this.muted) {
      this.unlock();
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
    if (this.musicGain && this.ctx) {
      try {
        this.musicGain.gain.setTargetAtTime(enabled && !this.muted ? 0.022 : 0, this.ctx.currentTime, 0.25);
      } catch {
        // ignore
      }
    }
  }

  private playGuitarPluck(freq: number, amp: number, duration: number): void {
    if (this.muted || !this.musicEnabled) return;
    try {
      const ctx = this.getContext();
      if (!ctx || ctx.state === 'suspended') return;
      if (!this.musicGain) {
        this.musicGain = ctx.createGain();
        this.musicGain.gain.value = 0.022;
        this.musicGain.connect(ctx.destination);
      }
      const now = ctx.currentTime;
      const oscMain = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      // Warm nylon/acoustic blend: triangle body + gentle sine overtone
      oscMain.type = 'triangle';
      oscMain.frequency.setValueAtTime(freq, now);
      oscHarm.type = 'sine';
      oscHarm.frequency.setValueAtTime(freq * 2, now);

      const harmGain = ctx.createGain();
      harmGain.gain.value = 0.24;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(1800, freq * 4.2), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.9), now + duration * 0.75);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(amp, now + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      oscMain.connect(filter);
      oscHarm.connect(harmGain);
      harmGain.connect(filter);
      filter.connect(env);
      env.connect(this.musicGain);

      oscMain.start(now);
      oscHarm.start(now);
      oscMain.stop(now + duration + 0.04);
      oscHarm.stop(now + duration + 0.04);
    } catch {
      // ignore
    }
  }

  public setZone(zoneId: ZoneId): void {
    if (this.currentZone === zoneId) return;
    this.currentZone = zoneId;
    // Gently realign to phrase boundary if music is off so the next entry opens cleanly on beat 1
    if (!this.musicEnabled || this.musicTimer === null) {
      this.musicStep = 0;
    }
  }

  private playMelodyVoice(freq: number, amp: number, duration: number): void {
    if (this.muted || !this.musicEnabled) return;
    try {
      const ctx = this.getContext();
      if (!ctx || ctx.state === 'suspended') return;
      if (!this.musicGain) {
        this.musicGain = ctx.createGain();
        this.musicGain.gain.value = 0.022;
        this.musicGain.connect(ctx.destination);
      }
      const now = ctx.currentTime;
      const oscBody = ctx.createOscillator();
      const oscBell = ctx.createOscillator();
      const bellGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      // Soft warm flute / wooden bell blend
      oscBody.type = 'sine';
      oscBody.frequency.setValueAtTime(freq, now);
      oscBell.type = 'triangle';
      oscBell.frequency.setValueAtTime(freq * 2, now);
      bellGain.gain.value = 0.14;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(2600, freq * 3.4), now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(amp, now + 0.036);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      oscBody.connect(filter);
      oscBell.connect(bellGain);
      bellGain.connect(filter);
      filter.connect(env);
      env.connect(this.musicGain);

      oscBody.start(now);
      oscBell.start(now);
      oscBody.stop(now + duration + 0.04);
      oscBell.stop(now + duration + 0.04);
    } catch {
      // ignore
    }
  }

  private startMusicLoop(): void {
    if (typeof window === 'undefined' || !this.musicEnabled || this.muted || this.musicTimer !== null) return;
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      if (!this.musicGain) {
        this.musicGain = ctx.createGain();
        this.musicGain.gain.value = 0.022;
        this.musicGain.connect(ctx.destination);
      } else {
        this.musicGain.gain.setTargetAtTime(0.022, ctx.currentTime, 0.25);
      }

      const tick = () => {
        if (!this.musicEnabled || this.muted) {
          this.stopMusicLoop();
          return;
        }
        const zoneMusic = ZONE_MUSIC[this.currentZone] ?? ZONE_MUSIC.velke_brezno;
        const stepIdx = this.musicStep % zoneMusic.arpeggio.length;
        const arpEntry = zoneMusic.arpeggio[stepIdx];
        this.playGuitarPluck(arpEntry.note, arpEntry.amp, arpEntry.dur);

        const melodyEntry = zoneMusic.melody[stepIdx];
        if (melodyEntry) {
          this.playMelodyVoice(melodyEntry.note, melodyEntry.amp, melodyEntry.dur);
        }

        this.musicStep = (this.musicStep + 1) % zoneMusic.arpeggio.length;
        // Tiny gentle humanization (~±7 ms)
        const jitter = (Math.random() - 0.5) * 14;
        this.musicTimer = window.setTimeout(tick, zoneMusic.stepMs + jitter);
      };

      tick();
    } catch {
      this.stopMusicLoop();
    }
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      try {
        window.clearTimeout(this.musicTimer);
      } catch {
        // ignore
      }
      this.musicTimer = null;
    }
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

  private playFilteredTone(
    freqStart: number,
    freqMid: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    filterType: BiquadFilterType,
    filterFreqStart: number,
    filterFreqEnd: number,
    q = 1.5,
    delay = 0,
  ): void {
    if (this.muted) return;
    try {
      const ctx = this.getContext();
      if (!ctx || ctx.state === 'suspended') return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqMid), now + duration * 0.32);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      filter.type = filterType;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(Math.max(40, filterFreqStart), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterFreqEnd), now + duration);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.018, duration * 0.18));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.03);
    } catch {
      // ignore
    }
  }

  private playSweptNoise(
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q = 1.4,
    delay = 0,
  ): void {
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
      const now = ctx.currentTime + delay;
      filter.type = filterType;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.04, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.03);
    } catch {
      // ignore
    }
  }

  // Zlatá mince: stoupající pentatonický cink s teplým jiskřivým alikvotem
  public playCoin(comboStep = 0): void {
    if (this.muted) return;
    const idx = Math.max(0, Math.min(COIN_PENTATONIC.length - 1, Math.floor(comboStep)));
    const freq = COIN_PENTATONIC[idx];
    this.playTone(freq, 0.22, 'sine', 0.075, 0);
    this.playTone(freq * 1.5, 0.16, 'triangle', 0.024, 0.015);
    this.playTone(freq * 2, 0.28, 'sine', 0.038, 0.035);
    this.playTone(freq * 3, 0.18, 'sine', 0.014, 0.05);
  }

  // Veselý dvojitý psí štěkot "haf-haf!"
  public playDogBark(): void {
    if (this.muted) return;
    const barks = [
      { delay: 0, base: 330, peak: 520, end: 255, dur: 0.115 },
      { delay: 0.165, base: 375, peak: 590, end: 280, dur: 0.125 },
    ];
    for (const b of barks) {
      this.playFilteredTone(b.base, b.peak, b.end, b.dur, 'sawtooth', 0.055, 'lowpass', 1400, 520, 1.3, b.delay);
      this.playFilteredTone(b.base * 0.98, b.peak * 0.95, b.end * 0.95, b.dur * 0.9, 'triangle', 0.042, 'lowpass', 1100, 420, 0.9, b.delay);
      this.playNoise(0.065, 0.022, 1250, 'bandpass', b.delay);
    }
  }

  // Legrační nosové kachní "kvák-kvák!"
  public playDuckQuack(): void {
    if (this.muted) return;
    const quacks = [
      { delay: 0, fStart: 540, fMid: 495, fEnd: 310, dur: 0.145, bpStart: 1220, bpEnd: 780 },
      { delay: 0.19, fStart: 500, fMid: 445, fEnd: 285, dur: 0.16, bpStart: 1120, bpEnd: 700 },
    ];
    for (const q of quacks) {
      this.playFilteredTone(q.fStart, q.fMid, q.fEnd, q.dur, 'sawtooth', 0.072, 'bandpass', q.bpStart, q.bpEnd, 3.2, q.delay);
      this.playFilteredTone(q.fStart * 1.98, q.fMid * 1.9, q.fEnd * 1.85, q.dur * 0.8, 'triangle', 0.022, 'bandpass', q.bpStart * 1.3, q.bpEnd * 1.15, 2.4, q.delay);
    }
  }

  // Ostré mechanické cvaknutí závěrky foťáku "cvak!"
  public playShutter(): void {
    if (this.muted) return;
    // První lamela + lehký mechanický ráz
    this.playNoise(0.026, 0.09, 3400, 'highpass', 0);
    this.playTone(155, 0.048, 'triangle', 0.075, 0, 56);
    // Druhá lamela + jemný zpětný doraz
    this.playNoise(0.032, 0.078, 2600, 'highpass', 0.056);
    this.playTone(1920, 0.024, 'sine', 0.02, 0.058, 1280);
  }

  // Retro obchodní pokladna "cink-kačink!"
  public playCashRegister(): void {
    if (this.muted) return;
    // Krátké cvaknutí šuplíku
    this.playNoise(0.045, 0.036, 1500, 'bandpass', 0);
    this.playTone(190, 0.055, 'triangle', 0.045, 0, 95);
    // Kovové cinknutí (G6 + alikvoty)
    this.playTone(1567.98, 0.44, 'sine', 0.068, 0.035);
    this.playTone(3135.96, 0.3, 'sine', 0.034, 0.035);
    this.playTone(2793.83, 0.16, 'triangle', 0.016, 0.035);
    // Jasná velká tercie "kačink!" (G6 + B6)
    this.playTone(1567.98, 0.5, 'sine', 0.055, 0.145);
    this.playTone(1975.53, 0.54, 'sine', 0.066, 0.145);
    this.playTone(3951.07, 0.28, 'sine', 0.024, 0.15);
  }

  // Svěží zrychlovací závan "fúúú!"
  public playBoost(): void {
    if (this.muted) return;
    this.playSweptNoise(0.36, 0.062, 'bandpass', 320, 2650, 1.65, 0);
    this.playTone(235, 0.32, 'sine', 0.048, 0.01, 790);
    this.playTone(470, 0.24, 'triangle', 0.018, 0.06, 1180);
  }

  // Oslavné konfety: pop + kaskáda jiskřivých zvonků
  public playConfetti(): void {
    if (this.muted) return;
    // Party popper "puk!"
    this.playTone(290, 0.075, 'sine', 0.095, 0, 72);
    this.playSweptNoise(0.15, 0.072, 'bandpass', 1400, 3200, 1.2, 0.01);
    // Kaskáda cinků
    const sparkle = [783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32];
    sparkle.forEach((freq, idx) => {
      const delay = 0.05 + idx * 0.048;
      this.playTone(freq, 0.3, 'sine', 0.048, delay);
      this.playTone(freq * 2, 0.18, 'triangle', 0.018, delay + 0.01);
    });
  }

  // Triumfální 5-tónová teplá žesťová fanfára při postupu v hodnosti
  public playRankUp(): void {
    if (this.muted) return;
    const notes: ReadonlyArray<{ f: number; d: number; dur: number; v: number }> = [
      { f: 392.0, d: 0.0, dur: 0.14, v: 0.056 }, // G4
      { f: 523.25, d: 0.12, dur: 0.14, v: 0.06 }, // C5
      { f: 659.25, d: 0.24, dur: 0.15, v: 0.062 }, // E5
      { f: 783.99, d: 0.37, dur: 0.2, v: 0.066 }, // G5
      { f: 1046.5, d: 0.56, dur: 0.72, v: 0.072 }, // C6
    ];
    for (const n of notes) {
      this.playFilteredTone(n.f, n.f * 1.003, n.f, n.dur, 'sawtooth', n.v * 0.62, 'lowpass', n.f * 3.8, n.f * 2.1, 0.9, n.d);
      this.playTone(n.f, n.dur * 1.02, 'triangle', n.v * 0.78, n.d);
    }
    // Teplá kvinta a lesk pod závěrečným tónem
    this.playTone(783.99, 0.66, 'triangle', 0.036, 0.56);
    this.playTone(523.25, 0.68, 'sine', 0.032, 0.56);
    this.playTone(1567.98, 0.5, 'sine', 0.022, 0.59);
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
