// SPDX-License-Identifier: GPL-3.0-only
import type { StageBackgroundId } from './voxelBackgrounds';

export const AMBIENT_AUDIO_STORAGE_KEY = 'skinvil.ambientAudioEnabled';
export const THEME_CROSSFADE_SECONDS = 1.5;
export const PHRASE_INTERVAL_MIN_MS = 5000;
export const PHRASE_INTERVAL_MAX_MS = 12000;

const MASTER_TARGET_GAIN = 0.78;
const START_FADE_SECONDS = 0.85;
const STOP_FADE_SECONDS = 0.45;
const VISIBILITY_FADE_SECONDS = 0.4;

export interface AmbientDroneSpec {
  /** Base MIDI notes for continuous warm drone / ethereal pad oscillators. */
  midiNotes: readonly [number, number] | readonly [number, number, number];
  /** Per-oscillator waveform types. */
  waveforms: readonly OscillatorType[];
  /** Per-oscillator detune in cents. */
  detunesCents: readonly number[];
  /** Low-pass cutoff center frequency in Hz. */
  filterHz: number;
  /** Slow LFO modulation rate in Hz. */
  lfoRateHz: number;
  /** Slow LFO filter cutoff modulation depth in Hz. */
  lfoFilterDepthHz: number;
  /** Subtle pitch shimmer depth in cents (0 for steady bass drone). */
  lfoPitchCents: number;
  /** Continuous pad/drone bus gain (kept discreet behind melodic notes). */
  gain: number;
}

export interface AmbientNoiseSpec {
  filterType: BiquadFilterType;
  filterHz: number;
  filterQ: number;
  lfoRateHz: number;
  lfoDepthHz: number;
  gain: number;
}

export interface AmbientThemeSpec {
  id: StageBackgroundId;
  /** Musical mode description (for inspection & tests). */
  modeLabel: string;
  /** Chord voicings expressed as MIDI note numbers (3 to 5 notes each). */
  voicings: readonly (readonly number[])[];
  /** Attack time in seconds (soft felt-piano / celesta / pad bloom). */
  attackSec: number;
  /** Long release time in seconds. */
  releaseSec: number;
  /** Peak gain per voice before theme/master buses. */
  voiceGain: number;
  /** Relative level of the detuned triangle oscillator layered with the sine oscillator. */
  triangleMix: number;
  /** Detune offset in cents applied to the warm triangle oscillator. */
  triangleDetuneCents: number;
  /** Octave shift in semitones for the triangle layer (0 = unison warmth, 12 = crystalline celesta). */
  triangleSemitoneOffset: number;
  /** Voice low-pass filter cutoff at note onset (Hz). */
  filterPeakHz: number;
  /** Voice low-pass filter cutoff during decay tail (Hz). */
  filterSustainHz: number;
  /** Wet send amount into the shared stereo ConvolverNode reverb (0..1). */
  reverbSend: number;
  /** Dry amount into the master bus (0..1). */
  drySend: number;
  /** Minimum organic delay between phrases in ms (5000..12000). */
  intervalMinMs: number;
  /** Maximum organic delay between phrases in ms (5000..12000). */
  intervalMaxMs: number;
  /** Minimum arpeggio spacing between notes inside a phrase (seconds). */
  stepMinSec: number;
  /** Maximum arpeggio spacing between notes inside a phrase (seconds). */
  stepMaxSec: number;
  /** Minimum notes picked per phrase. */
  minNotes: number;
  /** Maximum notes picked per phrase. */
  maxNotes: number;
  /** Subtle scene-adapted filtered atmospheric noise layer. */
  atmosphere: AmbientNoiseSpec;
  /** Optional continuous drone or modulated pad layer (Nether Wastes & The End). */
  drone?: AmbientDroneSpec;
}

/**
 * 7 distinct procedural musical themes synchronized with Skinvil's 3D Skybox backgrounds,
 * inspired by calm, minimalist voxel sandbox piano and ambient pads.
 */
export const AMBIENT_THEMES: Readonly<Record<StageBackgroundId, AmbientThemeSpec>> = {
  // 1. No Background: warm minimalist piano in C Major / C Lydian, very airy
  none: {
    id: 'none',
    modeLabel: 'C Major / Lydian',
    voicings: [
      [48, 55, 62, 64, 71], // Cmaj9 (C3 G3 D4 E4 B4)
      [48, 57, 62, 66, 69], // D6/C — Lydian #4 (F#4)
      [47, 55, 62, 67, 71], // Gadd9/B
      [48, 55, 64, 66, 71], // Cmaj7#11
      [45, 52, 59, 60, 67], // Am9
      [52, 59, 62, 67, 71], // Em7
    ],
    attackSec: 0.045,
    releaseSec: 3.9,
    voiceGain: 0.052,
    triangleMix: 0.34,
    triangleDetuneCents: 4.5,
    triangleSemitoneOffset: 0,
    filterPeakHz: 1480,
    filterSustainHz: 660,
    reverbSend: 0.44,
    drySend: 0.78,
    intervalMinMs: 6400,
    intervalMaxMs: 12000,
    stepMinSec: 0.55,
    stepMaxSec: 0.98,
    minNotes: 2,
    maxNotes: 4,
    atmosphere: {
      filterType: 'lowpass',
      filterHz: 320,
      filterQ: 0.7,
      lfoRateHz: 0.05,
      lfoDepthHz: 60,
      gain: 0.004,
    },
  },

  // 2. Sunny Overworld: bright, nostalgic chords in F Lydian + subtle meadow breeze
  overworldDay: {
    id: 'overworldDay',
    modeLabel: 'F Lydian',
    voicings: [
      [53, 60, 64, 69, 72], // Fmaj7 (F3 C4 E4 A4 C5)
      [53, 60, 67, 69, 71], // Fmaj9#11 (Lydian B4)
      [48, 55, 64, 67, 74], // Cmaj9
      [55, 62, 64, 67, 71], // G6
      [45, 52, 60, 64, 67], // Am7
      [50, 57, 64, 65, 72], // Dm9
    ],
    attackSec: 0.055,
    releaseSec: 4.5,
    voiceGain: 0.054,
    triangleMix: 0.42,
    triangleDetuneCents: 5.5,
    triangleSemitoneOffset: 0,
    filterPeakHz: 1860,
    filterSustainHz: 820,
    reverbSend: 0.5,
    drySend: 0.76,
    intervalMinMs: 5200,
    intervalMaxMs: 10800,
    stepMinSec: 0.42,
    stepMaxSec: 0.85,
    minNotes: 3,
    maxNotes: 5,
    atmosphere: {
      filterType: 'bandpass',
      filterHz: 540,
      filterQ: 1.5,
      lfoRateHz: 0.09,
      lfoDepthHz: 185,
      gain: 0.011,
    },
  },

  // 3. Sunset Horizon: warm harmonies in D Dorian with long golden decay
  sunsetPlains: {
    id: 'sunsetPlains',
    modeLabel: 'D Dorian',
    voicings: [
      [50, 57, 64, 65, 72], // Dm9 (D3 A3 E4 F4 C5)
      [50, 59, 62, 67, 71], // G/D (Dorian natural 6th B3/B4)
      [48, 55, 59, 64, 67], // Cmaj7
      [52, 59, 62, 67, 69], // Em7add11
      [45, 52, 57, 60, 67], // Am7
      [53, 57, 60, 64, 69], // Fmaj7
    ],
    attackSec: 0.085,
    releaseSec: 5.6,
    voiceGain: 0.05,
    triangleMix: 0.48,
    triangleDetuneCents: -6,
    triangleSemitoneOffset: 0,
    filterPeakHz: 1340,
    filterSustainHz: 540,
    reverbSend: 0.58,
    drySend: 0.72,
    intervalMinMs: 5800,
    intervalMaxMs: 11600,
    stepMinSec: 0.55,
    stepMaxSec: 1.05,
    minNotes: 3,
    maxNotes: 5,
    atmosphere: {
      filterType: 'lowpass',
      filterHz: 410,
      filterQ: 0.85,
      lfoRateHz: 0.06,
      lfoDepthHz: 110,
      gain: 0.0085,
    },
  },

  // 4. Starry Night: crystalline music-box / celesta notes in E Minor pentatonic
  starryNight: {
    id: 'starryNight',
    modeLabel: 'E Minor Pentatonic',
    voicings: [
      [64, 67, 71, 74, 79], // E4 G4 B4 D5 G5
      [67, 71, 74, 76, 83], // G4 B4 D5 E5 B5
      [69, 71, 76, 79, 81], // A4 B4 E5 G5 A5
      [62, 67, 71, 76, 79], // D4 G4 B4 E5 G5
      [64, 69, 74, 76, 83], // E4 A4 D5 E5 B5
    ],
    attackSec: 0.018,
    releaseSec: 3.7,
    voiceGain: 0.044,
    triangleMix: 0.28,
    triangleDetuneCents: 7,
    triangleSemitoneOffset: 12,
    filterPeakHz: 3200,
    filterSustainHz: 1280,
    reverbSend: 0.64,
    drySend: 0.68,
    intervalMinMs: 5000,
    intervalMaxMs: 11000,
    stepMinSec: 0.34,
    stepMaxSec: 0.72,
    minNotes: 3,
    maxNotes: 5,
    atmosphere: {
      filterType: 'bandpass',
      filterHz: 780,
      filterQ: 2.1,
      lfoRateHz: 0.05,
      lfoDepthHz: 140,
      gain: 0.0055,
    },
  },

  // 5. Snowy Taiga: clear winter tones in B Minor + very discreet arctic breeze
  snowyTaiga: {
    id: 'snowyTaiga',
    modeLabel: 'B Minor',
    voicings: [
      [47, 54, 61, 62, 69], // Bm9 (B2 F#3 C#4 D4 A4)
      [55, 59, 62, 66, 71], // Gmaj7
      [54, 61, 62, 69, 73], // Dmaj7/F#
      [52, 59, 66, 67, 74], // Em9
      [45, 52, 57, 59, 64], // Asus2
    ],
    attackSec: 0.032,
    releaseSec: 4.2,
    voiceGain: 0.048,
    triangleMix: 0.36,
    triangleDetuneCents: 5,
    triangleSemitoneOffset: 0,
    filterPeakHz: 2240,
    filterSustainHz: 920,
    reverbSend: 0.55,
    drySend: 0.74,
    intervalMinMs: 5600,
    intervalMaxMs: 11600,
    stepMinSec: 0.48,
    stepMaxSec: 0.92,
    minNotes: 3,
    maxNotes: 4,
    atmosphere: {
      filterType: 'bandpass',
      filterHz: 940,
      filterQ: 2.3,
      lfoRateHz: 0.11,
      lfoDepthHz: 270,
      gain: 0.0095,
    },
  },

  // 6. Nether Wastes: warm low drone + rare cavernous echoes (cozy, kid-friendly)
  netherRealm: {
    id: 'netherRealm',
    modeLabel: 'Warm Cavernous Modal Drone',
    voicings: [
      [50, 57, 62, 64, 69], // Dsus2 (D3 A3 D4 E4 A4)
      [46, 53, 58, 62, 65], // Bbmaj7/F
      [48, 55, 60, 62, 67], // Cadd9
      [55, 62, 65, 69, 74], // Gm9
      [50, 57, 60, 65, 69], // Dm7
    ],
    attackSec: 0.15,
    releaseSec: 5.3,
    voiceGain: 0.043,
    triangleMix: 0.5,
    triangleDetuneCents: -5,
    triangleSemitoneOffset: 0,
    filterPeakHz: 980,
    filterSustainHz: 430,
    reverbSend: 0.68,
    drySend: 0.6,
    intervalMinMs: 6600,
    intervalMaxMs: 12000,
    stepMinSec: 0.65,
    stepMaxSec: 1.2,
    minNotes: 2,
    maxNotes: 3,
    atmosphere: {
      filterType: 'lowpass',
      filterHz: 250,
      filterQ: 0.9,
      lfoRateHz: 0.055,
      lfoDepthHz: 65,
      gain: 0.01,
    },
    drone: {
      midiNotes: [38, 45], // D2 + A2 warm open fifth
      waveforms: ['sine', 'triangle'],
      detunesCents: [0, 4],
      filterHz: 235,
      lfoRateHz: 0.07,
      lfoFilterDepthHz: 60,
      lfoPitchCents: 0,
      gain: 0.025,
    },
  },

  // 7. The End: ethereal spatial pad with slow modulation and long cosmic echoes
  endVoid: {
    id: 'endVoid',
    modeLabel: 'Eb Lydian Ethereal Pad',
    voicings: [
      [51, 58, 65, 67, 74], // Ebmaj9 (Eb3 Bb3 F4 G4 D5)
      [56, 63, 67, 70, 75], // Abmaj7
      [53, 60, 63, 67, 72], // Fm9
      [48, 55, 62, 63, 70], // Cm9
      [51, 58, 62, 69, 74], // Ebmaj9#11 (Lydian A4)
    ],
    attackSec: 0.36,
    releaseSec: 6.4,
    voiceGain: 0.042,
    triangleMix: 0.56,
    triangleDetuneCents: -7.5,
    triangleSemitoneOffset: 0,
    filterPeakHz: 1580,
    filterSustainHz: 620,
    reverbSend: 0.74,
    drySend: 0.56,
    intervalMinMs: 6000,
    intervalMaxMs: 12000,
    stepMinSec: 0.65,
    stepMaxSec: 1.25,
    minNotes: 2,
    maxNotes: 4,
    atmosphere: {
      filterType: 'bandpass',
      filterHz: 640,
      filterQ: 1.8,
      lfoRateHz: 0.06,
      lfoDepthHz: 210,
      gain: 0.007,
    },
    drone: {
      midiNotes: [51, 58, 65], // Eb3 + Bb3 + F4 floating fifth-stack pad
      waveforms: ['sine', 'triangle', 'sine'],
      detunesCents: [-3, 6, -5],
      filterHz: 620,
      lfoRateHz: 0.08,
      lfoFilterDepthHz: 220,
      lfoPitchCents: 4,
      gain: 0.021,
    },
  },
};

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates a soft, stereo diffused hall/cloud impulse response completely in memory
 * (zero external audio files) with smooth pre-bloom and warm high-frequency damping.
 */
export function createStereoReverbImpulse(
  ctx: BaseAudioContext,
  durationSec = 3.2,
  decay = 2.7
): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const bloomSamples = Math.max(1, Math.floor(sampleRate * 0.028));
  let seedL = 0x6d2b79f5;
  let seedR = 0x9e3779b9;
  let lpL = 0;
  let lpR = 0;

  const nextRand = (s: number): [number, number] => {
    let t = (s + 0x6d2b79f5) | 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const val = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
    return [t, val];
  };

  for (let i = 0; i < length; i += 1) {
    const progress = i / length;
    const bloom = i < bloomSamples ? i / bloomSamples : 1;
    const env =
      bloom *
      Math.pow(1 - progress, decay) *
      (0.66 * Math.exp(-3.1 * progress) + 0.34 * Math.exp(-1.05 * progress));

    let rawL: number;
    let rawR: number;
    [seedL, rawL] = nextRand(seedL);
    [seedR, rawR] = nextRand(seedR);

    // Progressive one-pole low-pass damping so high frequencies soften naturally over time
    const damp = 0.42 - 0.28 * progress;
    lpL += damp * (rawL - lpL);
    lpR += damp * (rawR - lpR);

    left[i] = lpL * env * 0.45;
    right[i] = lpR * env * 0.45;
  }

  // Subtle decorrelated early reflections for gentle stereo width
  const earlyTaps: ReadonlyArray<[number, number, number]> = [
    [0.019, 0.16, 0.04],
    [0.029, 0.04, 0.15],
    [0.043, 0.11, -0.05],
    [0.061, -0.04, 0.1],
  ];
  for (const [sec, gainL, gainR] of earlyTaps) {
    const idx = Math.floor(sampleRate * sec);
    if (idx < length) {
      left[idx] += gainL;
      right[idx] += gainR;
    }
  }

  return buffer;
}

/**
 * Generates a seamless Pink-ish / Warm Brownian loopable noise buffer in memory
 * for subtle scene-specific wind, studio air, and horizon atmosphere.
 */
function createSeamlessWarmNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec = 4.5
): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(64, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let seed = 0x243f6a88;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;

  for (let i = 0; i < length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const white = ((seed >>> 0) / 4294967296) * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14;
  }

  // Crossfade last 5% with start of buffer so looping has zero seam click
  const crossLen = Math.max(8, Math.floor(length * 0.05));
  for (let i = 0; i < crossLen; i += 1) {
    const alpha = i / crossLen;
    const tailIdx = length - crossLen + i;
    data[tailIdx] = data[tailIdx] * (1 - alpha) + data[i] * alpha;
  }

  return buffer;
}

function rampParamLinear(
  param: AudioParam,
  fromVal: number,
  toVal: number,
  now: number,
  durationSec: number
): void {
  param.cancelScheduledValues(now);
  param.setValueAtTime(fromVal, now);
  param.linearRampToValueAtTime(toVal, now + Math.max(0.01, durationSec));
}

interface ActiveThemeSession {
  readonly theme: AmbientThemeSpec;
  readonly busGain: GainNode;
  readonly dryGain: GainNode;
  readonly reverbSendGain: GainNode;
  currentBusGain: number;
  phraseTimerId: ReturnType<typeof setTimeout> | null;
  cleanupTimerId: ReturnType<typeof setTimeout> | null;
  lastVoicingIndex: number;
  disposed: boolean;
  readonly stopCallbacks: Array<() => void>;
}

export interface AmbientAudioEngineOptions {
  initialTheme?: StageBackgroundId;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  audioContextFactory?: () => AudioContext;
  rng?: () => number;
}

/**
 * 100% offline procedural Web Audio API ambient music and atmosphere synthesizer.
 * Defaults to OFF on first launch and persists the user's preference in localStorage.
 */
export class AmbientAudioEngine {
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  private readonly createContext: () => AudioContext;
  private readonly rng: () => number;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbWetGain: GainNode | null = null;
  private sharedNoiseBuffer: AudioBuffer | null = null;
  private currentMasterGain = 0;

  private enabled: boolean;
  private currentThemeId: StageBackgroundId;
  private activeSession: ActiveThemeSession | null = null;
  private readonly fadingOutSessions = new Set<ActiveThemeSession>();

  private isPausedByVisibility = false;
  private stopSuspendTimerId: ReturnType<typeof setTimeout> | null = null;
  private visibilitySuspendTimerId: ReturnType<typeof setTimeout> | null = null;
  private unlockListenersBound = false;
  private isDisposed = false;

  private readonly listeners = new Set<(enabled: boolean, theme: StageBackgroundId) => void>();

  private readonly handleVisibilityChange = (): void => {
    if (this.isDisposed || typeof document === 'undefined') return;
    const hidden =
      document.hidden === true || document.visibilityState === 'hidden';
    if (hidden) {
      this.pauseForHiddenVisibility();
    } else {
      this.resumeFromHiddenVisibility();
    }
  };

  private readonly handleUserGestureUnlock = (): void => {
    if (!this.enabled || this.isDisposed) {
      this.unbindGestureUnlockListeners();
      return;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume?.().catch(() => {});
    }
    this.unbindGestureUnlockListeners();
  };

  constructor(options: AmbientAudioEngineOptions = {}) {
    this.currentThemeId = options.initialTheme ?? 'none';
    this.rng = options.rng ?? Math.random;
    this.storage =
      options.storage !== undefined ? options.storage : this.resolveDefaultStorage();
    this.createContext =
      options.audioContextFactory ?? (() => this.createBrowserAudioContext());

    this.enabled = this.readPersistedEnabled();

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }

    // If the user previously enabled audio in localStorage, restore active state cleanly
    if (this.enabled) {
      this.activateAudioGraph();
    }
  }

  public get isEnabled(): boolean {
    return this.enabled;
  }

  public get currentTheme(): StageBackgroundId {
    return this.currentThemeId;
  }

  public get currentThemeSpec(): AmbientThemeSpec {
    return AMBIENT_THEMES[this.currentThemeId];
  }

  public get isHiddenPaused(): boolean {
    return this.isPausedByVisibility;
  }

  public subscribe(
    listener: (enabled: boolean, theme: StageBackgroundId) => void
  ): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  public setEnabled(next: boolean): void {
    if (this.isDisposed || this.enabled === next) return;
    this.enabled = next;
    this.writePersistedEnabled(next);

    if (next) {
      this.activateAudioGraph();
    } else {
      this.deactivateAudioGraph();
    }

    this.emitState();
  }

  /**
   * Synchronizes the procedural soundtrack with the 3D viewport skybox background,
   * performing a smooth ~1.5s crossfade when audio is active.
   */
  public setTheme(nextTheme: StageBackgroundId): void {
    if (this.isDisposed || this.currentThemeId === nextTheme) return;
    this.currentThemeId = nextTheme;

    if (this.enabled && this.ctx && this.masterGain) {
      if (this.activeSession) {
        this.crossfadeOutSession(this.activeSession, THEME_CROSSFADE_SECONDS);
        this.activeSession = null;
      }
      this.activeSession = this.startThemeSession(
        AMBIENT_THEMES[nextTheme],
        THEME_CROSSFADE_SECONDS
      );
    }

    this.emitState();
  }

  /** Triggers a single procedural melodic phrase on the active theme (also exposed for deterministic testing). */
  public triggerPhraseNow(): number {
    if (!this.ctx || !this.activeSession || this.activeSession.disposed) {
      return 0;
    }
    return this.playMelodicPhrase(this.activeSession);
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.unbindGestureUnlockListeners();

    this.clearStopAndVisibilityTimers();

    if (this.activeSession) {
      this.destroySessionImmediately(this.activeSession);
      this.activeSession = null;
    }
    for (const session of this.fadingOutSessions) {
      this.destroySessionImmediately(session);
    }
    this.fadingOutSessions.clear();

    this.reverbConvolver?.disconnect();
    this.reverbWetGain?.disconnect();
    this.masterGain?.disconnect();

    if (this.ctx) {
      try {
        void this.ctx.close?.();
      } catch {
        // Ignore AudioContext close errors during page unload
      }
      this.ctx = null;
    }
    this.masterGain = null;
    this.reverbConvolver = null;
    this.reverbWetGain = null;
    this.sharedNoiseBuffer = null;
    this.listeners.clear();
  }

  private emitState(): void {
    for (const fn of this.listeners) {
      fn(this.enabled, this.currentThemeId);
    }
  }

  private resolveDefaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch {
      // Blocked storage in restricted environments
    }
    return null;
  }

  private readPersistedEnabled(): boolean {
    try {
      return this.storage?.getItem(AMBIENT_AUDIO_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private writePersistedEnabled(value: boolean): void {
    try {
      this.storage?.setItem(AMBIENT_AUDIO_STORAGE_KEY, value ? 'true' : 'false');
    } catch {
      // Ignore quota/storage errors
    }
  }

  private createBrowserAudioContext(): AudioContext {
    const g = globalThis as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = g.AudioContext ?? g.webkitAudioContext;
    if (!Ctor) {
      throw new Error('Web Audio API AudioContext is not available in this environment');
    }
    return new Ctor();
  }

  private ensureAudioContext(): boolean {
    if (this.ctx && this.masterGain && this.reverbConvolver) {
      return true;
    }

    try {
      const ctx = this.createContext();
      const master = ctx.createGain();
      master.gain.setValueAtTime(0, ctx.currentTime);
      master.connect(ctx.destination);

      const convolver = ctx.createConvolver();
      convolver.buffer = createStereoReverbImpulse(ctx, 3.2, 2.7);

      const wetGain = ctx.createGain();
      wetGain.gain.setValueAtTime(0.9, ctx.currentTime);
      convolver.connect(wetGain);
      wetGain.connect(master);

      this.ctx = ctx;
      this.masterGain = master;
      this.reverbConvolver = convolver;
      this.reverbWetGain = wetGain;
      this.sharedNoiseBuffer = createSeamlessWarmNoiseBuffer(ctx, 4.5);
      this.currentMasterGain = 0;
      return true;
    } catch {
      return false;
    }
  }

  private bindGestureUnlockListeners(): void {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = true;
    window.addEventListener('pointerdown', this.handleUserGestureUnlock, { passive: true });
    window.addEventListener('keydown', this.handleUserGestureUnlock, { passive: true });
  }

  private unbindGestureUnlockListeners(): void {
    if (!this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = false;
    window.removeEventListener('pointerdown', this.handleUserGestureUnlock);
    window.removeEventListener('keydown', this.handleUserGestureUnlock);
  }

  private clearStopAndVisibilityTimers(): void {
    if (this.stopSuspendTimerId !== null) {
      clearTimeout(this.stopSuspendTimerId);
      this.stopSuspendTimerId = null;
    }
    if (this.visibilitySuspendTimerId !== null) {
      clearTimeout(this.visibilitySuspendTimerId);
      this.visibilitySuspendTimerId = null;
    }
  }

  private activateAudioGraph(): void {
    this.clearStopAndVisibilityTimers();
    if (!this.ensureAudioContext() || !this.ctx || !this.masterGain) {
      return;
    }

    const isDocHidden =
      typeof document !== 'undefined' &&
      (document.hidden === true || document.visibilityState === 'hidden');
    this.isPausedByVisibility = isDocHidden;

    if (!isDocHidden) {
      if (this.ctx.state !== 'running') {
        void this.ctx.resume?.().catch(() => {});
        // Also arm passive first-gesture unlock in case persisted startup precedes user interaction
        this.bindGestureUnlockListeners();
      }

      const now = this.ctx.currentTime;
      rampParamLinear(
        this.masterGain.gain,
        this.currentMasterGain,
        MASTER_TARGET_GAIN,
        now,
        START_FADE_SECONDS
      );
      this.currentMasterGain = MASTER_TARGET_GAIN;
    }

    if (!this.activeSession || this.activeSession.theme.id !== this.currentThemeId) {
      if (this.activeSession) {
        this.crossfadeOutSession(this.activeSession, 0.4);
      }
      this.activeSession = this.startThemeSession(
        AMBIENT_THEMES[this.currentThemeId],
        START_FADE_SECONDS
      );
    }
  }

  private deactivateAudioGraph(): void {
    this.clearStopAndVisibilityTimers();
    this.unbindGestureUnlockListeners();
    this.isPausedByVisibility = false;

    if (!this.ctx || !this.masterGain) {
      return;
    }

    if (this.activeSession) {
      this.crossfadeOutSession(this.activeSession, STOP_FADE_SECONDS);
      this.activeSession = null;
    }

    const now = this.ctx.currentTime;
    rampParamLinear(
      this.masterGain.gain,
      this.currentMasterGain,
      0,
      now,
      STOP_FADE_SECONDS
    );
    this.currentMasterGain = 0;

    const ctxRef = this.ctx;
    this.stopSuspendTimerId = setTimeout(() => {
      this.stopSuspendTimerId = null;
      if (!this.enabled && !this.isDisposed && ctxRef.state === 'running') {
        void ctxRef.suspend?.().catch(() => {});
      }
    }, Math.ceil((STOP_FADE_SECONDS + 0.08) * 1000));
  }

  private pauseForHiddenVisibility(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.isPausedByVisibility) {
      return;
    }
    this.isPausedByVisibility = true;

    // Pause upcoming melodic phrase timer while window/tab is hidden
    if (this.activeSession && this.activeSession.phraseTimerId !== null) {
      clearTimeout(this.activeSession.phraseTimerId);
      this.activeSession.phraseTimerId = null;
    }

    const now = this.ctx.currentTime;
    rampParamLinear(
      this.masterGain.gain,
      this.currentMasterGain,
      0,
      now,
      VISIBILITY_FADE_SECONDS
    );
    this.currentMasterGain = 0;

    if (this.visibilitySuspendTimerId !== null) {
      clearTimeout(this.visibilitySuspendTimerId);
    }
    const ctxRef = this.ctx;
    this.visibilitySuspendTimerId = setTimeout(() => {
      this.visibilitySuspendTimerId = null;
      if (this.enabled && this.isPausedByVisibility && !this.isDisposed && ctxRef.state === 'running') {
        void ctxRef.suspend?.().catch(() => {});
      }
    }, Math.ceil((VISIBILITY_FADE_SECONDS + 0.08) * 1000));
  }

  private resumeFromHiddenVisibility(): void {
    if (!this.enabled || !this.isPausedByVisibility) {
      return;
    }
    this.isPausedByVisibility = false;

    if (this.visibilitySuspendTimerId !== null) {
      clearTimeout(this.visibilitySuspendTimerId);
      this.visibilitySuspendTimerId = null;
    }

    if (!this.ctx || !this.masterGain) {
      this.activateAudioGraph();
      return;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume?.().catch(() => {});
    }

    const now = this.ctx.currentTime;
    rampParamLinear(
      this.masterGain.gain,
      this.currentMasterGain,
      MASTER_TARGET_GAIN,
      now,
      START_FADE_SECONDS
    );
    this.currentMasterGain = MASTER_TARGET_GAIN;

    if (!this.activeSession) {
      this.activeSession = this.startThemeSession(
        AMBIENT_THEMES[this.currentThemeId],
        START_FADE_SECONDS
      );
    } else if (this.activeSession.phraseTimerId === null && !this.activeSession.disposed) {
      this.scheduleNextPhrase(this.activeSession, 900 + Math.floor(this.rng() * 900));
    }
  }

  private startThemeSession(
    theme: AmbientThemeSpec,
    fadeInSec: number
  ): ActiveThemeSession {
    const ctx = this.ctx!;
    const master = this.masterGain!;
    const convolver = this.reverbConvolver!;
    const now = ctx.currentTime;

    const busGain = ctx.createGain();
    busGain.gain.setValueAtTime(0, now);
    busGain.gain.linearRampToValueAtTime(1, now + Math.max(0.05, fadeInSec));

    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(theme.drySend, now);

    const reverbSendGain = ctx.createGain();
    reverbSendGain.gain.setValueAtTime(theme.reverbSend, now);

    busGain.connect(dryGain);
    dryGain.connect(master);

    busGain.connect(reverbSendGain);
    reverbSendGain.connect(convolver);

    const session: ActiveThemeSession = {
      theme,
      busGain,
      dryGain,
      reverbSendGain,
      currentBusGain: 1,
      phraseTimerId: null,
      cleanupTimerId: null,
      lastVoicingIndex: -1,
      disposed: false,
      stopCallbacks: [],
    };

    this.attachAtmosphereLayer(session);
    if (theme.drone) {
      this.attachContinuousDroneOrPad(session, theme.drone);
    }

    if (!this.isPausedByVisibility) {
      // Gentle opening phrase shortly after theme bloom, then organic 5-12s intervals
      const initialDelayMs = Math.floor(550 + this.rng() * 750);
      this.scheduleNextPhrase(session, initialDelayMs);
    }

    return session;
  }

  private attachAtmosphereLayer(session: ActiveThemeSession): void {
    if (!this.ctx || !this.sharedNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const spec = session.theme.atmosphere;

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.sharedNoiseBuffer;
    noiseSrc.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = spec.filterType;
    filter.frequency.setValueAtTime(spec.filterHz, now);
    filter.Q.setValueAtTime(spec.filterQ, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(spec.lfoRateHz, now);

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(spec.lfoDepthHz, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);

    const atmoGain = ctx.createGain();
    atmoGain.gain.setValueAtTime(spec.gain, now);

    noiseSrc.connect(filter);
    filter.connect(atmoGain);
    atmoGain.connect(session.busGain);

    noiseSrc.start(now);
    lfo.start(now);

    session.stopCallbacks.push(() => {
      try {
        noiseSrc.stop();
      } catch {
        // Already stopped
      }
      try {
        lfo.stop();
      } catch {
        // Already stopped
      }
      noiseSrc.disconnect();
      lfo.disconnect();
      lfoDepth.disconnect();
      filter.disconnect();
      atmoGain.disconnect();
    });
  }

  private attachContinuousDroneOrPad(
    session: ActiveThemeSession,
    drone: AmbientDroneSpec
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(drone.filterHz, now);
    filter.Q.setValueAtTime(0.85, now);

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(drone.gain, now);
    filter.connect(padGain);
    padGain.connect(session.busGain);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(drone.lfoRateHz, now);

    const lfoFilterDepth = ctx.createGain();
    lfoFilterDepth.gain.setValueAtTime(drone.lfoFilterDepthHz, now);
    lfo.connect(lfoFilterDepth);
    lfoFilterDepth.connect(filter.frequency);

    const oscs: OscillatorNode[] = [];
    const subGains: GainNode[] = [];
    const voiceScale = 1 / drone.midiNotes.length;

    drone.midiNotes.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = drone.waveforms[idx] ?? 'sine';
      osc.frequency.setValueAtTime(midiToFrequency(midi), now);
      osc.detune.setValueAtTime(drone.detunesCents[idx] ?? 0, now);

      if (drone.lfoPitchCents > 0) {
        const pitchDepth = ctx.createGain();
        pitchDepth.gain.setValueAtTime(
          drone.lfoPitchCents * (idx % 2 === 0 ? 1 : -1),
          now
        );
        lfo.connect(pitchDepth);
        pitchDepth.connect(osc.detune);
        subGains.push(pitchDepth);
      }

      const vGain = ctx.createGain();
      vGain.gain.setValueAtTime(voiceScale, now);
      osc.connect(vGain);
      vGain.connect(filter);
      osc.start(now);

      oscs.push(osc);
      subGains.push(vGain);
    });

    lfo.start(now);

    session.stopCallbacks.push(() => {
      for (const osc of oscs) {
        try {
          osc.stop();
        } catch {
          // Already stopped
        }
        osc.disconnect();
      }
      try {
        lfo.stop();
      } catch {
        // Already stopped
      }
      lfo.disconnect();
      lfoFilterDepth.disconnect();
      for (const g of subGains) {
        g.disconnect();
      }
      filter.disconnect();
      padGain.disconnect();
    });
  }

  private scheduleNextPhrase(session: ActiveThemeSession, customDelayMs?: number): void {
    if (session.disposed || this.isDisposed) return;
    if (session.phraseTimerId !== null) {
      clearTimeout(session.phraseTimerId);
    }

    const minMs = Math.max(PHRASE_INTERVAL_MIN_MS, session.theme.intervalMinMs);
    const maxMs = Math.min(PHRASE_INTERVAL_MAX_MS, session.theme.intervalMaxMs);
    const delayMs =
      customDelayMs !== undefined
        ? customDelayMs
        : Math.floor(minMs + this.rng() * (maxMs - minMs));

    session.phraseTimerId = setTimeout(() => {
      session.phraseTimerId = null;
      if (session.disposed || this.isDisposed || !this.enabled || this.isPausedByVisibility) {
        return;
      }
      this.playMelodicPhrase(session);
      this.scheduleNextPhrase(session);
    }, delayMs);
  }

  private playMelodicPhrase(session: ActiveThemeSession): number {
    if (!this.ctx || session.disposed) return 0;
    const { theme } = session;
    const voicings = theme.voicings;
    if (voicings.length === 0) return 0;

    // Pick a voicing without repeating the immediately preceding chord
    let chordIdx = Math.floor(this.rng() * voicings.length);
    if (voicings.length > 1 && chordIdx === session.lastVoicingIndex) {
      chordIdx = (chordIdx + 1 + Math.floor(this.rng() * (voicings.length - 1))) % voicings.length;
    }
    session.lastVoicingIndex = chordIdx;

    const rawChord = [...voicings[chordIdx]];
    const noteCount = Math.min(
      rawChord.length,
      theme.minNotes + Math.floor(this.rng() * (theme.maxNotes - theme.minNotes + 1))
    );

    // Choose non-repetitive melodic contour (ascending, descending, pendulum, or open leap)
    const contourRoll = this.rng();
    let ordered: number[];
    if (contourRoll < 0.36) {
      ordered = rawChord.slice(0, noteCount);
    } else if (contourRoll < 0.68) {
      ordered = rawChord.slice(rawChord.length - noteCount).reverse();
    } else if (contourRoll < 0.88) {
      // Pendulum: bass/root -> upper colour tone -> middle inner voice -> top
      ordered = [];
      let lo = 0;
      let hi = rawChord.length - 1;
      while (ordered.length < noteCount && lo <= hi) {
        ordered.push(rawChord[lo++]);
        if (ordered.length < noteCount && lo <= hi) {
          ordered.push(rawChord[hi--]);
        }
      }
    } else {
      // Gentle shuffled subset anchored on a lower harmonic note first
      const rest = rawChord.slice(1);
      for (let i = rest.length - 1; i > 0; i -= 1) {
        const j = Math.floor(this.rng() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      ordered = [rawChord[0], ...rest.slice(0, Math.max(0, noteCount - 1))];
    }

    let offsetSec = 0.02;
    for (let i = 0; i < ordered.length; i += 1) {
      const midi = ordered[i];
      // Subtle human velocity curve: soft accent on first or top note, delicate inner notes
      const humanize = 0.84 + this.rng() * 0.28;
      this.triggerPolyphonicVoice(session, midi, offsetSec, humanize);

      const step =
        theme.stepMinSec + this.rng() * (theme.stepMaxSec - theme.stepMinSec);
      offsetSec += step;
    }

    return ordered.length;
  }

  private triggerPolyphonicVoice(
    session: ActiveThemeSession,
    midiNote: number,
    delayOffsetSec: number,
    velocityScale: number
  ): void {
    if (!this.ctx || session.disposed) return;
    const ctx = this.ctx;
    const { theme } = session;

    const startTime = ctx.currentTime + Math.max(0, delayOffsetSec);
    const attackEnd = startTime + theme.attackSec;
    const endTime = attackEnd + theme.releaseSec;
    const peakGain = theme.voiceGain * velocityScale;

    const baseFreq = midiToFrequency(midiNote);
    const triFreq = midiToFrequency(midiNote + theme.triangleSemitoneOffset);
    const microJitterCents = (this.rng() - 0.5) * 3;

    // Warm dual-oscillator voice: pure sine + slightly detuned triangle
    const oscSine = ctx.createOscillator();
    oscSine.type = 'sine';
    oscSine.frequency.setValueAtTime(baseFreq, startTime);
    oscSine.detune.setValueAtTime(microJitterCents, startTime);

    const oscTri = ctx.createOscillator();
    oscTri.type = 'triangle';
    oscTri.frequency.setValueAtTime(triFreq, startTime);
    oscTri.detune.setValueAtTime(
      theme.triangleDetuneCents - microJitterCents,
      startTime
    );

    const triGain = ctx.createGain();
    triGain.gain.setValueAtTime(theme.triangleMix, startTime);

    // Per-voice low-pass BiquadFilterNode softening attack transients into warm felt-piano bloom
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(0.7, startTime);
    filter.frequency.setValueAtTime(theme.filterPeakHz, startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(80, theme.filterSustainHz),
      startTime + theme.attackSec + theme.releaseSec * 0.65
    );

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, startTime);
    envGain.gain.linearRampToValueAtTime(peakGain, attackEnd);
    envGain.gain.exponentialRampToValueAtTime(
      0.00015,
      Math.max(attackEnd + 0.05, endTime - 0.04)
    );
    envGain.gain.linearRampToValueAtTime(0, endTime);

    oscSine.connect(filter);
    oscTri.connect(triGain);
    triGain.connect(filter);
    filter.connect(envGain);
    envGain.connect(session.busGain);

    oscSine.start(startTime);
    oscTri.start(startTime);
    oscSine.stop(endTime + 0.04);
    oscTri.stop(endTime + 0.04);

    let cleaned = false;
    const cleanupVoice = () => {
      if (cleaned) return;
      cleaned = true;
      oscSine.disconnect();
      oscTri.disconnect();
      triGain.disconnect();
      filter.disconnect();
      envGain.disconnect();
    };

    oscSine.onended = cleanupVoice;
  }

  private crossfadeOutSession(session: ActiveThemeSession, fadeSec: number): void {
    if (session.disposed) return;
    session.disposed = true;

    if (session.phraseTimerId !== null) {
      clearTimeout(session.phraseTimerId);
      session.phraseTimerId = null;
    }

    if (!this.ctx) {
      this.destroySessionImmediately(session);
      return;
    }

    const now = this.ctx.currentTime;
    rampParamLinear(
      session.busGain.gain,
      session.currentBusGain,
      0,
      now,
      fadeSec
    );
    session.currentBusGain = 0;

    this.fadingOutSessions.add(session);
    session.cleanupTimerId = setTimeout(() => {
      session.cleanupTimerId = null;
      this.fadingOutSessions.delete(session);
      this.destroySessionImmediately(session);
    }, Math.ceil((fadeSec + 0.12) * 1000));
  }

  private destroySessionImmediately(session: ActiveThemeSession): void {
    session.disposed = true;
    if (session.phraseTimerId !== null) {
      clearTimeout(session.phraseTimerId);
      session.phraseTimerId = null;
    }
    if (session.cleanupTimerId !== null) {
      clearTimeout(session.cleanupTimerId);
      session.cleanupTimerId = null;
    }
    for (const stopFn of session.stopCallbacks) {
      stopFn();
    }
    session.stopCallbacks.length = 0;
    session.busGain.disconnect();
    session.dryGain.disconnect();
    session.reverbSendGain.disconnect();
  }
}
