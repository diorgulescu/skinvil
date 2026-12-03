// SPDX-License-Identifier: GPL-3.0-only
import type { StageBackgroundId } from './voxelBackgrounds';

export const AMBIENT_AUDIO_STORAGE_KEY = 'skinvil.ambientAudioEnabled';
export const THEME_CROSSFADE_SECONDS = 1.5;
export const BPM_MIN = 64;
export const BPM_MAX = 86;
export const STEPS_PER_BAR = 16;
export const BARS_PER_CYCLE = 4;
export const STEPS_PER_CYCLE = STEPS_PER_BAR * BARS_PER_CYCLE;

const MASTER_TARGET_GAIN = 0.78;
const START_FADE_SECONDS = 0.85;
const STOP_FADE_SECONDS = 0.45;
const VISIBILITY_FADE_SECONDS = 0.4;
const SCHEDULER_INTERVAL_MS = 50;
const SCHEDULER_LOOKAHEAD_SEC = 0.14;

/**
 * Dynamic arrangement sections automated across 4-bar cycles so the soundtrack
 * breathes naturally like a voxel sandbox score:
 * Intro (piano/pad) -> Bass Entry -> Full Groove (x2) -> Atmospheric Break (no drums) -> Reprise.
 */
export type ArrangementSection =
  | 'intro'
  | 'bassEntry'
  | 'fullGroove'
  | 'atmosphericBreak'
  | 'reprise';

export const ARRANGEMENT_FLOW: readonly ArrangementSection[] = [
  'intro',
  'bassEntry',
  'fullGroove',
  'fullGroove',
  'atmosphericBreak',
  'reprise',
];

export type EarCandyKind = 'harpCascade' | 'reverseSwell' | 'crystalHarmonics';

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

export interface ThemeChordSpec {
  /** Chord label for musical inspection. */
  name: string;
  /** Bass root MIDI note (warm low register, typically MIDI 36..47 / C2..B2). */
  bassRootMidi: number;
  /** Bass fifth (or fourth/sixth harmonic anchor) MIDI note for syncopated lines. */
  bassFifthMidi: number;
  /** 5-note warm chord voicing in MIDI [0..4] from lower-mid to upper melodic tone. */
  notes: readonly [number, number, number, number, number];
  /** Upper crystalline chord tones for harp/celesta ear-candy and octave accents. */
  shimmerNotes: readonly [number, number, number, number];
}

export interface MotifStepSpec {
  /** 16th-note subdivision index within a bar (0..15). */
  step: number;
  /** Chord tone indices (0..4) into ThemeChordSpec.notes; multiple indices voice a soft chord/dyad. */
  degrees: readonly number[];
  /** Optional semitone/octave shift (e.g. +12 for crystalline upper register). */
  semitoneShift?: number;
  /** Relative velocity multiplier (0.35..1.15). */
  velocity: number;
  /** Sustain multiplier relative to theme.releaseSec (0.35..1.35). */
  gate?: number;
}

export type BassPitchRole = 'root' | 'fifth' | 'octave' | 'approach';

export interface BassStepSpec {
  /** 16th-note subdivision index within a bar (0..15). */
  step: number;
  /** Harmonic pitch role relative to the current bar's chord (and next bar's root for approach). */
  role: BassPitchRole;
  /** Relative velocity (0.45..1.1). */
  velocity: number;
  /** Note length in 16th-note steps. */
  durationSteps: number;
  /** If true, triggers only on the 4th bar of the cycle (barIndex === 3) as a turnaround fill. */
  turnaroundOnly?: boolean;
}

export type PercussionKind = 'kick' | 'woodblock' | 'brush';

export interface PercussionStepSpec {
  /** 16th-note subdivision index within a bar (0..15). */
  step: number;
  kind: PercussionKind;
  velocity: number;
  /** Optional probability (0..1) for subtle human ghost-note variation. */
  probability?: number;
  /** If true, plays only on Bar 4 (barIndex === 3) as a subtle turnaround accent. */
  turnaroundOnly?: boolean;
}

export interface AmbientThemeSpec {
  id: StageBackgroundId;
  /** Musical mode description (for inspection & tests). */
  modeLabel: string;
  /** Tempo in beats per minute (64..86 BPM). */
  bpm: number;
  /** 16th-note swing ratio (0.50 = straight, 0.52..0.57 = warm organic swing). */
  swing: number;
  /** 4-chord harmonic progression (1 chord per bar across a 4-bar cycle). */
  progression: readonly [
    ThemeChordSpec,
    ThemeChordSpec,
    ThemeChordSpec,
    ThemeChordSpec,
  ];
  /** Legacy-compatible chord voicings mirror derived from the 4-bar progression. */
  voicings: readonly (readonly number[])[];
  /** 3 distinct melodic/arpeggio motif variations (16 steps per bar) to prevent repetition. */
  motifs: readonly [
    readonly MotifStepSpec[],
    readonly MotifStepSpec[],
    readonly MotifStepSpec[],
  ];
  /** Sparse syncopated bass pattern used during Bass Entry. */
  bassPatternSparse: readonly BassStepSpec[];
  /** Richer syncopated bass pattern (with Bar-4 octave/fifth fills) for Full Groove & Reprise. */
  bassPatternGroove: readonly BassStepSpec[];
  /** Discreet lo-fi percussion pattern (soft sine kick, woodblock/rimshot, soft brush). */
  percussionPattern: readonly PercussionStepSpec[];
  /** Attack time in seconds (soft felt-piano / celesta / mallet / pad bloom). */
  attackSec: number;
  /** Release time in seconds for melodic/chord voices. */
  releaseSec: number;
  /** Peak gain per melodic voice before theme/master buses. */
  voiceGain: number;
  /** Peak gain for the warm triangle + sub-sine bass synthesizer. */
  bassGain: number;
  /** Overall level multiplier for the discreet lo-fi percussion layer. */
  drumGain: number;
  /** Relative level of the detuned triangle oscillator layered with the sine oscillator. */
  triangleMix: number;
  /** Detune offset in cents applied to the warm triangle oscillator. */
  triangleDetuneCents: number;
  /** Semitone shift for the triangle layer (0 = unison warmth, 12 = crystalline celesta). */
  triangleSemitoneOffset: number;
  /** Voice low-pass filter cutoff at note onset (Hz). */
  filterPeakHz: number;
  /** Voice low-pass filter cutoff during decay tail (Hz). */
  filterSustainHz: number;
  /** Tempo-synced stereo ping-pong delay subdivision in 16th notes (e.g. 3 = dotted 8th, 2 = 8th). */
  delaySteps: number;
  /** Stereo ping-pong delay feedback (0.22..0.42). */
  delayFeedback: number;
  /** Send level from melodic/ear-candy voices into stereo ping-pong delay (0..1). */
  delaySend: number;
  /** Wet send amount into the shared stereo ConvolverNode reverb (0..1). */
  reverbSend: number;
  /** Dry amount into the master bus (0..1). */
  drySend: number;
  /** Subtle scene-adapted filtered atmospheric noise layer. */
  atmosphere: AmbientNoiseSpec;
  /** Optional continuous drone or modulated pad layer (Nether Wastes & The End). */
  drone?: AmbientDroneSpec;
}

/**
 * 7 procedural rhythmic & melodic themes synchronized with Skinvil's 3D Skybox backgrounds,
 * inspired by Subwoofer Lullaby, Living Mice, Aria Math, and Otherside.
 */
export const AMBIENT_THEMES: Readonly<Record<StageBackgroundId, AmbientThemeSpec>> = {
  // 1. No Background: warm minimalist felt-piano & delicate pulse in C Major / Lydian (70 BPM, Living Mice vibe)
  none: {
    id: 'none',
    modeLabel: 'C Major / Lydian',
    bpm: 70,
    swing: 0.54,
    progression: [
      {
        name: 'Cmaj9',
        bassRootMidi: 36, // C2
        bassFifthMidi: 43, // G2
        notes: [48, 55, 62, 64, 71], // C3 G3 D4 E4 B4
        shimmerNotes: [72, 74, 76, 79], // C5 D5 E5 G5
      },
      {
        name: 'D6/C',
        bassRootMidi: 38, // D2
        bassFifthMidi: 45, // A2
        notes: [48, 57, 62, 66, 69], // C3 A3 D4 F#4 (Lydian #11) A4
        shimmerNotes: [74, 78, 81, 83], // D5 F#5 A5 B5
      },
      {
        name: 'Em7',
        bassRootMidi: 40, // E2
        bassFifthMidi: 47, // B2
        notes: [52, 59, 62, 67, 71], // E3 B3 D4 G4 B4
        shimmerNotes: [71, 74, 76, 79], // B4 D5 E5 G5
      },
      {
        name: 'Am9',
        bassRootMidi: 45, // A2
        bassFifthMidi: 40, // E2
        notes: [45, 52, 59, 60, 67], // A2 E3 B3 C4 G4
        shimmerNotes: [71, 72, 76, 79], // B4 C5 E5 G5
      },
    ],
    voicings: [
      [48, 55, 62, 64, 71],
      [48, 57, 62, 66, 69],
      [52, 59, 62, 67, 71],
      [45, 52, 59, 60, 67],
    ],
    motifs: [
      // Motif A: airy broken felt-piano chord + contemplative upper answer
      [
        { step: 0, degrees: [0, 2], velocity: 0.88, gate: 1.15 },
        { step: 4, degrees: [3], velocity: 0.72, gate: 0.9 },
        { step: 6, degrees: [4], velocity: 0.82, gate: 1.05 },
        { step: 11, degrees: [2], velocity: 0.64, gate: 0.85 },
        { step: 14, degrees: [3], velocity: 0.68, gate: 0.8 },
      ],
      // Motif B: Living Mice-inspired gentle syncopated ascending Lydian bells
      [
        { step: 0, degrees: [0, 1], velocity: 0.82, gate: 1.1 },
        { step: 3, degrees: [2], velocity: 0.74, gate: 0.85 },
        { step: 6, degrees: [3], velocity: 0.84, gate: 0.95 },
        { step: 9, degrees: [4], velocity: 0.9, gate: 1.1 },
        { step: 12, degrees: [2, 4], velocity: 0.7, gate: 0.9 },
      ],
      // Motif C: delicate descending cascade with soft octave grace tone
      [
        { step: 0, degrees: [0, 3], velocity: 0.85, gate: 1.2 },
        { step: 4, degrees: [4], velocity: 0.78, gate: 0.9 },
        { step: 8, degrees: [3], velocity: 0.72, gate: 0.9 },
        { step: 10, degrees: [2], velocity: 0.68, gate: 0.85 },
        { step: 13, degrees: [1], semitoneShift: 12, velocity: 0.62, gate: 0.85 },
      ],
    ],
    bassPatternSparse: [
      { step: 0, role: 'root', velocity: 0.85, durationSteps: 6 },
      { step: 10, role: 'fifth', velocity: 0.68, durationSteps: 4 },
    ],
    bassPatternGroove: [
      { step: 0, role: 'root', velocity: 0.9, durationSteps: 5 },
      { step: 6, role: 'root', velocity: 0.65, durationSteps: 3 },
      { step: 10, role: 'fifth', velocity: 0.76, durationSteps: 4 },
      { step: 14, role: 'octave', velocity: 0.74, durationSteps: 2, turnaroundOnly: true },
    ],
    percussionPattern: [
      { step: 0, kind: 'kick', velocity: 0.75 },
      { step: 4, kind: 'brush', velocity: 0.55 },
      { step: 10, kind: 'woodblock', velocity: 0.62 },
      { step: 12, kind: 'brush', velocity: 0.58 },
      { step: 14, kind: 'woodblock', velocity: 0.5, turnaroundOnly: true },
    ],
    attackSec: 0.04,
    releaseSec: 2.9,
    voiceGain: 0.048,
    bassGain: 0.058,
    drumGain: 0.72,
    triangleMix: 0.34,
    triangleDetuneCents: 4.5,
    triangleSemitoneOffset: 0,
    filterPeakHz: 1560,
    filterSustainHz: 680,
    delaySteps: 3,
    delayFeedback: 0.3,
    delaySend: 0.24,
    reverbSend: 0.44,
    drySend: 0.78,
    atmosphere: {
      filterType: 'lowpass',
      filterHz: 320,
      filterQ: 0.7,
      lfoRateHz: 0.05,
      lfoDepthHz: 60,
      gain: 0.004,
    },
  },

  // 2. Sunny Overworld: F Lydian nostalgic chords + upbeat bouncy groove (78 BPM, Subwoofer Lullaby / Otherside)
  overworldDay: {
    id: 'overworldDay',
    modeLabel: 'F Lydian',
    bpm: 78,
    swing: 0.55,
    progression: [
      {
        name: 'Fmaj7',
        bassRootMidi: 41, // F2
        bassFifthMidi: 48, // C3
        notes: [53, 60, 64, 69, 72], // F3 C4 E4 A4 C5
        shimmerNotes: [72, 76, 79, 81], // C5 E5 G5 A5
      },
      {
        name: 'G6/F',
        bassRootMidi: 43, // G2
        bassFifthMidi: 38, // D2
        notes: [53, 59, 62, 67, 71], // F3 B3 (Lydian #11) D4 G4 B4
        shimmerNotes: [71, 74, 79, 83], // B4 D5 G5 B5
      },
      {
        name: 'Em7',
        bassRootMidi: 40, // E2
        bassFifthMidi: 47, // B2
        notes: [52, 59, 64, 67, 74], // E3 B3 E4 G4 D5
        shimmerNotes: [74, 76, 79, 83], // D5 E5 G5 B5
      },
      {
        name: 'Am9',
        bassRootMidi: 45, // A2
        bassFifthMidi: 40, // E2
        notes: [48, 55, 60, 64, 71], // C3 G3 C4 E4 B4
        shimmerNotes: [72, 76, 79, 84], // C5 E5 G5 C6
      },
    ],
    voicings: [
      [53, 60, 64, 69, 72],
      [53, 59, 62, 67, 71],
      [52, 59, 64, 67, 74],
      [48, 55, 60, 64, 71],
    ],
    motifs: [
      // Motif A: Subwoofer Lullaby warm pulsing chords + nostalgic top melody
      [
        { step: 0, degrees: [0, 1, 2], velocity: 0.86, gate: 1.05 },
        { step: 3, degrees: [3], velocity: 0.78, gate: 0.8 },
        { step: 6, degrees: [1, 2], velocity: 0.72, gate: 0.85 },
        { step: 8, degrees: [4], velocity: 0.92, gate: 1.1 },
        { step: 12, degrees: [3], velocity: 0.76, gate: 0.85 },
        { step: 14, degrees: [2], velocity: 0.68, gate: 0.75 },
      ],
      // Motif B: Otherside-inspired bouncy syncopated Lydian arpeggio
      [
        { step: 0, degrees: [0, 2], velocity: 0.9, gate: 0.85 },
        { step: 2, degrees: [1], velocity: 0.68, gate: 0.65 },
        { step: 4, degrees: [3], velocity: 0.84, gate: 0.75 },
        { step: 7, degrees: [4], velocity: 0.88, gate: 0.9 },
        { step: 10, degrees: [2], velocity: 0.76, gate: 0.75 },
        { step: 12, degrees: [3], velocity: 0.82, gate: 0.8 },
        { step: 15, degrees: [4], velocity: 0.66, gate: 0.65 },
      ],
      // Motif C: sunlit open-fifth answer with shimmering high bell
      [
        { step: 0, degrees: [0, 1], velocity: 0.84, gate: 1.2 },
        { step: 4, degrees: [4], velocity: 0.86, gate: 1.0 },
        { step: 6, degrees: [3], velocity: 0.74, gate: 0.85 },
        { step: 10, degrees: [2, 4], velocity: 0.8, gate: 1.05 },
        { step: 14, degrees: [1], semitoneShift: 12, velocity: 0.64, gate: 0.8 },
      ],
    ],
    bassPatternSparse: [
      { step: 0, role: 'root', velocity: 0.88, durationSteps: 5 },
      { step: 6, role: 'fifth', velocity: 0.72, durationSteps: 4 },
      { step: 12, role: 'root', velocity: 0.75, durationSteps: 3 },
    ],
    bassPatternGroove: [
      { step: 0, role: 'root', velocity: 0.94, durationSteps: 4 },
      { step: 6, role: 'root', velocity: 0.74, durationSteps: 2 },
      { step: 8, role: 'fifth', velocity: 0.82, durationSteps: 3 },
      { step: 12, role: 'root', velocity: 0.78, durationSteps: 2 },
      { step: 14, role: 'octave', velocity: 0.84, durationSteps: 2, turnaroundOnly: true },
      { step: 15, role: 'approach', velocity: 0.68, durationSteps: 1, turnaroundOnly: true },
    ],
    percussionPattern: [
      { step: 0, kind: 'kick', velocity: 0.86 },
      { step: 2, kind: 'brush', velocity: 0.52 },
      { step: 4, kind: 'woodblock', velocity: 0.74 },
      { step: 6, kind: 'brush', velocity: 0.58 },
      { step: 7, kind: 'brush', velocity: 0.42, probability: 0.65 },
      { step: 10, kind: 'kick', velocity: 0.78 },
      { step: 12, kind: 'woodblock', velocity: 0.76 },
      { step: 14, kind: 'brush', velocity: 0.6 },
    ],
    attackSec: 0.038,
    releaseSec: 2.7,
    voiceGain: 0.05,
    bassGain: 0.068,
    drumGain: 0.85,
    triangleMix: 0.42,
    triangleDetuneCents: 5.5,
    triangleSemitoneOffset: 0,
    filterPeakHz: 1960,
    filterSustainHz: 840,
    delaySteps: 3,
    delayFeedback: 0.33,
    delaySend: 0.28,
    reverbSend: 0.48,
    drySend: 0.76,
    atmosphere: {
      filterType: 'bandpass',
      filterHz: 540,
      filterQ: 1.5,
      lfoRateHz: 0.09,
      lfoDepthHz: 185,
      gain: 0.01,
    },
  },

  // 3. Sunset Horizon: warm D Dorian polyrhythmic handpan/piano harmonies (82 BPM, Aria Math vibe)
  sunsetPlains: {
    id: 'sunsetPlains',
    modeLabel: 'D Dorian',
    bpm: 82,
    swing: 0.53,
    progression: [
      {
        name: 'Dm9',
        bassRootMidi: 38, // D2
        bassFifthMidi: 45, // A2
        notes: [50, 57, 64, 65, 72], // D3 A3 E4 F4 C5
        shimmerNotes: [74, 76, 77, 81], // D5 E5 F5 A5
      },
      {
        name: 'G6/D',
        bassRootMidi: 43, // G2
        bassFifthMidi: 38, // D2
        notes: [50, 59, 62, 67, 71], // D3 B3 (Dorian 6th) D4 G4 B4
        shimmerNotes: [71, 74, 79, 83], // B4 D5 G5 B5
      },
      {
        name: 'Cmaj9',
        bassRootMidi: 36, // C2
        bassFifthMidi: 43, // G2
        notes: [48, 55, 59, 64, 74], // C3 G3 B3 E4 D5
        shimmerNotes: [72, 74, 76, 79], // C5 D5 E5 G5
      },
      {
        name: 'Asus4/E',
        bassRootMidi: 45, // A2
        bassFifthMidi: 40, // E2
        notes: [52, 57, 62, 64, 69], // E3 A3 D4 E4 A4
        shimmerNotes: [74, 76, 81, 83], // D5 E5 A5 B5
      },
    ],
    voicings: [
      [50, 57, 64, 65, 72],
      [50, 59, 62, 67, 71],
      [48, 55, 59, 64, 74],
      [52, 57, 62, 64, 69],
    ],
    motifs: [
      // Motif A: Aria Math signature 3+3+3+3+2+2 warm polyrhythmic arpeggio
      [
        { step: 0, degrees: [0, 1], velocity: 0.9, gate: 0.95 },
        { step: 3, degrees: [2], velocity: 0.8, gate: 0.8 },
        { step: 6, degrees: [3], velocity: 0.86, gate: 0.85 },
        { step: 9, degrees: [4], velocity: 0.92, gate: 0.95 },
        { step: 12, degrees: [2], velocity: 0.76, gate: 0.75 },
        { step: 14, degrees: [3], velocity: 0.74, gate: 0.75 },
      ],
      // Motif B: golden-hour syncopated Dorian melody over warm fifths
      [
        { step: 0, degrees: [0, 2], velocity: 0.88, gate: 1.15 },
        { step: 4, degrees: [4], velocity: 0.84, gate: 0.95 },
        { step: 7, degrees: [3], velocity: 0.78, gate: 0.85 },
        { step: 10, degrees: [1, 3], velocity: 0.82, gate: 1.0 },
        { step: 13, degrees: [2], velocity: 0.7, gate: 0.8 },
      ],
      // Motif C: rising & falling handpan pendulum
      [
        { step: 0, degrees: [0], velocity: 0.86, gate: 1.0 },
        { step: 2, degrees: [1], velocity: 0.72, gate: 0.75 },
        { step: 5, degrees: [3], velocity: 0.84, gate: 0.85 },
        { step: 8, degrees: [4], velocity: 0.9, gate: 1.05 },
        { step: 11, degrees: [3], velocity: 0.74, gate: 0.8 },
        { step: 14, degrees: [2], velocity: 0.72, gate: 0.85 },
      ],
    ],
    bassPatternSparse: [
      { step: 0, role: 'root', velocity: 0.9, durationSteps: 5 },
      { step: 9, role: 'fifth', velocity: 0.76, durationSteps: 5 },
    ],
    bassPatternGroove: [
      { step: 0, role: 'root', velocity: 0.94, durationSteps: 4 },
      { step: 6, role: 'fifth', velocity: 0.78, durationSteps: 3 },
      { step: 9, role: 'root', velocity: 0.82, durationSteps: 3 },
      { step: 12, role: 'fifth', velocity: 0.74, durationSteps: 2 },
      { step: 14, role: 'octave', velocity: 0.86, durationSteps: 2, turnaroundOnly: true },
    ],
    percussionPattern: [
      { step: 0, kind: 'kick', velocity: 0.88 },
      { step: 3, kind: 'woodblock', velocity: 0.68 },
      { step: 4, kind: 'brush', velocity: 0.56 },
      { step: 6, kind: 'kick', velocity: 0.72 },
      { step: 8, kind: 'brush', velocity: 0.52 },
      { step: 10, kind: 'kick', velocity: 0.78 },
      { step: 12, kind: 'woodblock', velocity: 0.76 },
      { step: 14, kind: 'brush', velocity: 0.62 },
      { step: 15, kind: 'woodblock', velocity: 0.54, turnaroundOnly: true },
    ],
    attackSec: 0.05,
    releaseSec: 3.6,
    voiceGain: 0.048,
    bassGain: 0.068,
    drumGain: 0.88,
    triangleMix: 0.48,
    triangleDetuneCents: -6,
    triangleSemitoneOffset: 0,
    filterPeakHz: 1460,
    filterSustainHz: 560,
    delaySteps: 3,
    delayFeedback: 0.35,
    delaySend: 0.3,
    reverbSend: 0.56,
    drySend: 0.72,
    atmosphere: {
      filterType: 'lowpass',
      filterHz: 410,
      filterQ: 0.85,
      lfoRateHz: 0.06,
      lfoDepthHz: 110,
      gain: 0.008,
    },
  },

  // 4. Starry Night: crystalline celesta / music-box in E Minor pentatonic (74 BPM)
  starryNight: {
    id: 'starryNight',
    modeLabel: 'E Minor Pentatonic',
    bpm: 74,
    swing: 0.56,
    progression: [
      {
        name: 'Em7',
        bassRootMidi: 40, // E2
        bassFifthMidi: 47, // B2
        notes: [64, 67, 71, 74, 79], // E4 G4 B4 D5 G5
        shimmerNotes: [76, 79, 83, 86], // E5 G5 B5 D6
      },
      {
        name: 'G6',
        bassRootMidi: 43, // G2
        bassFifthMidi: 38, // D2
        notes: [62, 67, 71, 76, 83], // D4 G4 B4 E5 B5
        shimmerNotes: [74, 79, 83, 88], // D5 G5 B5 E6
      },
      {
        name: 'Cadd9',
        bassRootMidi: 36, // C2
        bassFifthMidi: 43, // G2
        notes: [60, 67, 71, 74, 79], // C4 G4 B4 D5 G5
        shimmerNotes: [74, 76, 79, 83], // D5 E5 G5 B5
      },
      {
        name: 'D6sus4',
        bassRootMidi: 38, // D2
        bassFifthMidi: 45, // A2
        notes: [62, 69, 71, 76, 81], // D4 A4 B4 E5 A5
        shimmerNotes: [76, 79, 81, 86], // E5 G5 A5 D6
      },
    ],
    voicings: [
      [64, 67, 71, 74, 79],
      [62, 67, 71, 76, 83],
      [60, 67, 71, 74, 79],
      [62, 69, 71, 76, 81],
    ],
    motifs: [
      // Motif A: twinkling music-box pentatonic arpeggio
      [
        { step: 0, degrees: [0], velocity: 0.84, gate: 1.0 },
        { step: 2, degrees: [1], velocity: 0.72, gate: 0.85 },
        { step: 4, degrees: [2], velocity: 0.82, gate: 0.9 },
        { step: 7, degrees: [4], velocity: 0.9, gate: 1.1 },
        { step: 10, degrees: [3], velocity: 0.76, gate: 0.9 },
        { step: 13, degrees: [2], velocity: 0.68, gate: 0.8 },
      ],
      // Motif B: shooting-star descending bell cascade
      [
        { step: 0, degrees: [0, 2], velocity: 0.82, gate: 1.1 },
        { step: 3, degrees: [4], velocity: 0.88, gate: 1.0 },
        { step: 6, degrees: [3], velocity: 0.78, gate: 0.9 },
        { step: 8, degrees: [2], velocity: 0.74, gate: 0.85 },
        { step: 11, degrees: [1], velocity: 0.7, gate: 0.8 },
        { step: 14, degrees: [3], velocity: 0.66, gate: 0.85 },
      ],
      // Motif C: nocturnal lullaby dyads
      [
        { step: 0, degrees: [0, 1], velocity: 0.84, gate: 1.2 },
        { step: 6, degrees: [2, 3], velocity: 0.8, gate: 1.05 },
        { step: 10, degrees: [4], velocity: 0.86, gate: 1.1 },
        { step: 14, degrees: [2], velocity: 0.65, gate: 0.8 },
      ],
    ],
    bassPatternSparse: [
      { step: 0, role: 'root', velocity: 0.82, durationSteps: 6 },
      { step: 10, role: 'fifth', velocity: 0.68, durationSteps: 4 },
    ],
    bassPatternGroove: [
      { step: 0, role: 'root', velocity: 0.86, durationSteps: 5 },
      { step: 7, role: 'fifth', velocity: 0.72, durationSteps: 3 },
      { step: 10, role: 'root', velocity: 0.76, durationSteps: 4 },
      { step: 14, role: 'octave', velocity: 0.78, durationSteps: 2, turnaroundOnly: true },
    ],
    percussionPattern: [
      { step: 0, kind: 'kick', velocity: 0.74 },
      { step: 4, kind: 'brush', velocity: 0.48 },
      { step: 6, kind: 'woodblock', velocity: 0.6 },
      { step: 9, kind: 'kick', velocity: 0.66 },
      { step: 12, kind: 'woodblock', velocity: 0.64 },
      { step: 14, kind: 'brush', velocity: 0.52 },
    ],
    attackSec: 0.018,
    releaseSec: 3.1,
    voiceGain: 0.042,
    bassGain: 0.056,
    drumGain: 0.72,
    triangleMix: 0.28,
    triangleDetuneCents: 7,
    triangleSemitoneOffset: 12,
    filterPeakHz: 3200,
    filterSustainHz: 1280,
    delaySteps: 3,
    delayFeedback: 0.38,
    delaySend: 0.34,
    reverbSend: 0.62,
    drySend: 0.68,
    atmosphere: {
      filterType: 'bandpass',
      filterHz: 780,
      filterQ: 2.1,
      lfoRateHz: 0.05,
      lfoDepthHz: 140,
      gain: 0.0055,
    },
  },

  // 5. Snowy Taiga: crisp winter tones in B Minor + nimble groove (86 BPM)
  snowyTaiga: {
    id: 'snowyTaiga',
    modeLabel: 'B Minor',
    bpm: 86,
    swing: 0.52,
    progression: [
      {
        name: 'Bm9',
        bassRootMidi: 47, // B2
        bassFifthMidi: 42, // F#2
        notes: [47, 54, 61, 62, 69], // B2 F#3 C#4 D4 A4
        shimmerNotes: [71, 73, 74, 78], // B4 C#5 D5 F#5
      },
      {
        name: 'Gmaj7',
        bassRootMidi: 43, // G2
        bassFifthMidi: 38, // D2
        notes: [55, 59, 62, 66, 71], // G3 B3 D4 F#4 B4
        shimmerNotes: [71, 74, 78, 83], // B4 D5 F#5 B5
      },
      {
        name: 'Dmaj7',
        bassRootMidi: 38, // D2
        bassFifthMidi: 45, // A2
        notes: [50, 57, 62, 66, 73], // D3 A3 D4 F#4 C#5
        shimmerNotes: [73, 74, 78, 81], // C#5 D5 F#5 A5
      },
      {
        name: 'Asus2',
        bassRootMidi: 45, // A2
        bassFifthMidi: 40, // E2
        notes: [45, 52, 57, 59, 69], // A2 E3 A3 B3 A4
        shimmerNotes: [71, 73, 76, 81], // B4 C#5 E5 A5
      },
    ],
    voicings: [
      [47, 54, 61, 62, 69],
      [55, 59, 62, 66, 71],
      [50, 57, 62, 66, 73],
      [45, 52, 57, 59, 69],
    ],
    motifs: [
      // Motif A: brisk interlocking winter 16th arpeggio
      [
        { step: 0, degrees: [0, 1], velocity: 0.88, gate: 0.85 },
        { step: 2, degrees: [2], velocity: 0.72, gate: 0.7 },
        { step: 4, degrees: [3], velocity: 0.84, gate: 0.8 },
        { step: 6, degrees: [1], velocity: 0.68, gate: 0.65 },
        { step: 8, degrees: [4], velocity: 0.9, gate: 0.95 },
        { step: 12, degrees: [3], velocity: 0.78, gate: 0.8 },
        { step: 14, degrees: [2], velocity: 0.72, gate: 0.75 },
      ],
      // Motif B: clear Nordic melody over open fifths
      [
        { step: 0, degrees: [0, 3], velocity: 0.86, gate: 1.1 },
        { step: 6, degrees: [4], velocity: 0.88, gate: 0.95 },
        { step: 10, degrees: [2], velocity: 0.78, gate: 0.85 },
        { step: 12, degrees: [3], velocity: 0.8, gate: 0.85 },
        { step: 15, degrees: [1], semitoneShift: 12, velocity: 0.66, gate: 0.7 },
      ],
      // Motif C: crystalline ice-bell syncopation
      [
        { step: 0, degrees: [0], velocity: 0.84, gate: 0.95 },
        { step: 3, degrees: [3], velocity: 0.8, gate: 0.8 },
        { step: 6, degrees: [4], velocity: 0.86, gate: 0.85 },
        { step: 9, degrees: [2], velocity: 0.76, gate: 0.8 },
        { step: 12, degrees: [1, 3], velocity: 0.82, gate: 0.95 },
      ],
    ],
    bassPatternSparse: [
      { step: 0, role: 'root', velocity: 0.88, durationSteps: 4 },
      { step: 8, role: 'fifth', velocity: 0.74, durationSteps: 4 },
    ],
    bassPatternGroove: [
      { step: 0, role: 'root', velocity: 0.92, durationSteps: 4 },
      { step: 6, role: 'root', velocity: 0.72, durationSteps: 2 },
      { step: 8, role: 'fifth', velocity: 0.8, durationSteps: 4 },
      { step: 12, role: 'root', velocity: 0.76, durationSteps: 2 },
      { step: 14, role: 'octave', velocity: 0.84, durationSteps: 2, turnaroundOnly: true },
    ],
    percussionPattern: [
      { step: 0, kind: 'kick', velocity: 0.84 },
      { step: 2, kind: 'brush', velocity: 0.5 },
      { step: 4, kind: 'woodblock', velocity: 0.72 },
      { step: 6, kind: 'brush', velocity: 0.54 },
      { step: 8, kind: 'kick', velocity: 0.78 },
      { step: 10, kind: 'brush', velocity: 0.52 },
      { step: 11, kind: 'kick', velocity: 0.66, turnaroundOnly: true },
      { step: 12, kind: 'woodblock', velocity: 0.74 },
      { step: 14, kind: 'brush', velocity: 0.58 },
    ],
    attackSec: 0.028,
    releaseSec: 2.8,
    voiceGain: 0.046,
    bassGain: 0.064,
    drumGain: 0.82,
    triangleMix: 0.36,
    triangleDetuneCents: 5,
    triangleSemitoneOffset: 0,
    filterPeakHz: 2300,
    filterSustainHz: 940,
    delaySteps: 2,
    delayFeedback: 0.34,
    delaySend: 0.28,
    reverbSend: 0.52,
    drySend: 0.74,
    atmosphere: {
      filterType: 'bandpass',
      filterHz: 940,
      filterQ: 2.3,
      lfoRateHz: 0.11,
      lfoDepthHz: 270,
      gain: 0.009,
    },
  },

  // 6. Nether Wastes: warm low drone + hypnotic modal groove (66 BPM, kid-friendly Ballad of the Cats / Warmth)
  netherRealm: {
    id: 'netherRealm',
    modeLabel: 'Warm Cavernous Modal Groove',
    bpm: 66,
    swing: 0.57,
    progression: [
      {
        name: 'Dm9',
        bassRootMidi: 38, // D2
        bassFifthMidi: 45, // A2
        notes: [50, 57, 62, 64, 69], // D3 A3 D4 E4 A4
        shimmerNotes: [69, 74, 76, 81], // A4 D5 E5 A5
      },
      {
        name: 'Bbmaj7',
        bassRootMidi: 46, // Bb2
        bassFifthMidi: 41, // F2
        notes: [46, 53, 58, 62, 69], // Bb2 F3 Bb3 D4 A4
        shimmerNotes: [70, 74, 77, 81], // Bb4 D5 F5 A5
      },
      {
        name: 'Gm9',
        bassRootMidi: 43, // G2
        bassFifthMidi: 38, // D2
        notes: [55, 58, 62, 65, 69], // G3 Bb3 D4 F4 A4
        shimmerNotes: [70, 74, 77, 79], // Bb4 D5 F5 G5
      },
      {
        name: 'Cadd9',
        bassRootMidi: 36, // C2
        bassFifthMidi: 43, // G2
        notes: [48, 55, 60, 62, 67], // C3 G3 C4 D4 G4
        shimmerNotes: [72, 74, 76, 79], // C5 D5 E5 G5
      },
    ],
    voicings: [
      [50, 57, 62, 64, 69],
      [46, 53, 58, 62, 69],
      [55, 58, 62, 65, 69],
      [48, 55, 60, 62, 67],
    ],
    motifs: [
      // Motif A: resonant cavernous mallet echoes
      [
        { step: 0, degrees: [0, 1], velocity: 0.84, gate: 1.2 },
        { step: 6, degrees: [3], velocity: 0.78, gate: 1.0 },
        { step: 10, degrees: [4], velocity: 0.82, gate: 1.1 },
        { step: 14, degrees: [2], velocity: 0.68, gate: 0.9 },
      ],
      // Motif B: hypnotic slow modal syncopation
      [
        { step: 0, degrees: [0], velocity: 0.82, gate: 1.1 },
        { step: 3, degrees: [2], velocity: 0.74, gate: 0.9 },
        { step: 6, degrees: [4], velocity: 0.84, gate: 1.05 },
        { step: 11, degrees: [3], velocity: 0.76, gate: 0.95 },
      ],
      // Motif C: warm glowing ember chords
      [
        { step: 0, degrees: [0, 2, 3], velocity: 0.8, gate: 1.3 },
        { step: 8, degrees: [4], velocity: 0.82, gate: 1.1 },
        { step: 12, degrees: [1, 3], velocity: 0.72, gate: 1.0 },
      ],
    ],
    bassPatternSparse: [
      { step: 0, role: 'root', velocity: 0.88, durationSteps: 6 },
      { step: 10, role: 'fifth', velocity: 0.74, durationSteps: 4 },
    ],
    bassPatternGroove: [
      { step: 0, role: 'root', velocity: 0.92, durationSteps: 5 },
      { step: 6, role: 'fifth', velocity: 0.76, durationSteps: 3 },
      { step: 10, role: 'root', velocity: 0.8, durationSteps: 4 },
      { step: 14, role: 'octave', velocity: 0.78, durationSteps: 2, turnaroundOnly: true },
    ],
    percussionPattern: [
      { step: 0, kind: 'kick', velocity: 0.82 },
      { step: 4, kind: 'brush', velocity: 0.46 },
      { step: 6, kind: 'woodblock', velocity: 0.62 },
      { step: 10, kind: 'kick', velocity: 0.74 },
      { step: 12, kind: 'woodblock', velocity: 0.66 },
      { step: 14, kind: 'brush', velocity: 0.5 },
    ],
    attackSec: 0.11,
    releaseSec: 3.9,
    voiceGain: 0.042,
    bassGain: 0.064,
    drumGain: 0.76,
    triangleMix: 0.5,
    triangleDetuneCents: -5,
    triangleSemitoneOffset: 0,
    filterPeakHz: 1080,
    filterSustainHz: 450,
    delaySteps: 3,
    delayFeedback: 0.38,
    delaySend: 0.34,
    reverbSend: 0.66,
    drySend: 0.62,
    atmosphere: {
      filterType: 'lowpass',
      filterHz: 250,
      filterQ: 0.9,
      lfoRateHz: 0.055,
      lfoDepthHz: 65,
      gain: 0.01,
    },
    drone: {
      midiNotes: [38, 45], // D2 + A2 warm fifth drone
      waveforms: ['sine', 'triangle'],
      detunesCents: [0, 4],
      filterHz: 230,
      lfoRateHz: 0.07,
      lfoFilterDepthHz: 58,
      lfoPitchCents: 0,
      gain: 0.02,
    },
  },

  // 7. The End: Eb Lydian ethereal modulated pad + zero-gravity pulse (64 BPM)
  endVoid: {
    id: 'endVoid',
    modeLabel: 'Eb Lydian Ethereal Pad',
    bpm: 64,
    swing: 0.54,
    progression: [
      {
        name: 'Ebmaj9',
        bassRootMidi: 39, // Eb2
        bassFifthMidi: 46, // Bb2
        notes: [51, 58, 65, 67, 74], // Eb3 Bb3 F4 G4 D5
        shimmerNotes: [74, 75, 79, 82], // D5 Eb5 G5 Bb5
      },
      {
        name: 'F6/Eb',
        bassRootMidi: 41, // F2
        bassFifthMidi: 48, // C3
        notes: [51, 60, 65, 69, 74], // Eb3 C4 F4 A4 (Eb Lydian #11) D5
        shimmerNotes: [74, 77, 81, 84], // D5 F5 A5 C6
      },
      {
        name: 'Cm9',
        bassRootMidi: 36, // C2
        bassFifthMidi: 43, // G2
        notes: [48, 55, 62, 63, 70], // C3 G3 D4 Eb4 Bb4
        shimmerNotes: [72, 74, 75, 79], // C5 D5 Eb5 G5
      },
      {
        name: 'Abmaj7#11',
        bassRootMidi: 44, // Ab2
        bassFifthMidi: 39, // Eb2
        notes: [56, 63, 67, 70, 74], // Ab3 Eb4 G4 Bb4 D5
        shimmerNotes: [74, 75, 79, 82], // D5 Eb5 G5 Bb5
      },
    ],
    voicings: [
      [51, 58, 65, 67, 74],
      [51, 60, 65, 69, 74],
      [48, 55, 62, 63, 70],
      [56, 63, 67, 70, 74],
    ],
    motifs: [
      // Motif A: floating starlight pad-bells
      [
        { step: 0, degrees: [0, 2], velocity: 0.84, gate: 1.25 },
        { step: 6, degrees: [4], velocity: 0.86, gate: 1.15 },
        { step: 11, degrees: [3], velocity: 0.76, gate: 1.0 },
      ],
      // Motif B: zero-gravity rising Lydian fifths
      [
        { step: 0, degrees: [0], velocity: 0.82, gate: 1.15 },
        { step: 4, degrees: [1], velocity: 0.74, gate: 0.95 },
        { step: 8, degrees: [3], velocity: 0.84, gate: 1.05 },
        { step: 12, degrees: [4], velocity: 0.88, gate: 1.15 },
      ],
      // Motif C: cosmic echo dyads
      [
        { step: 0, degrees: [0, 1], velocity: 0.82, gate: 1.3 },
        { step: 7, degrees: [2, 4], velocity: 0.8, gate: 1.15 },
        { step: 13, degrees: [3], semitoneShift: 12, velocity: 0.66, gate: 0.95 },
      ],
    ],
    bassPatternSparse: [
      { step: 0, role: 'root', velocity: 0.84, durationSteps: 7 },
      { step: 11, role: 'fifth', velocity: 0.68, durationSteps: 4 },
    ],
    bassPatternGroove: [
      { step: 0, role: 'root', velocity: 0.88, durationSteps: 6 },
      { step: 8, role: 'fifth', velocity: 0.74, durationSteps: 4 },
      { step: 12, role: 'root', velocity: 0.76, durationSteps: 2 },
      { step: 14, role: 'octave', velocity: 0.8, durationSteps: 2, turnaroundOnly: true },
    ],
    percussionPattern: [
      { step: 0, kind: 'kick', velocity: 0.78 },
      { step: 4, kind: 'brush', velocity: 0.46 },
      { step: 7, kind: 'woodblock', velocity: 0.56 },
      { step: 10, kind: 'brush', velocity: 0.48 },
      { step: 11, kind: 'kick', velocity: 0.68 },
      { step: 12, kind: 'woodblock', velocity: 0.6 },
      { step: 15, kind: 'brush', velocity: 0.44, turnaroundOnly: true },
    ],
    attackSec: 0.24,
    releaseSec: 4.6,
    voiceGain: 0.04,
    bassGain: 0.06,
    drumGain: 0.72,
    triangleMix: 0.54,
    triangleDetuneCents: -7.5,
    triangleSemitoneOffset: 0,
    filterPeakHz: 1620,
    filterSustainHz: 620,
    delaySteps: 3,
    delayFeedback: 0.4,
    delaySend: 0.36,
    reverbSend: 0.72,
    drySend: 0.58,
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
      gain: 0.018,
    },
  },
};

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Computes the exact duration in seconds of a 16th-note step (`0..15`) with swing.
 * Even steps (`0, 2, 4...`) lengthen slightly (`2 * swing * base16th`) while odd
 * off-beat 16th steps (`1, 3, 5...`) shorten (`2 * (1 - swing) * base16th`),
 * preserving the exact 8th-note & bar length!
 */
export function getSwungStepDurationSec(
  bpm: number,
  swing: number,
  stepIndex: number
): number {
  const clampedBpm = Math.min(BPM_MAX, Math.max(BPM_MIN, bpm));
  const clampedSwing = Math.min(0.66, Math.max(0.5, swing));
  const baseSixteenth = 60 / clampedBpm / 4;
  const pairEighth = baseSixteenth * 2;
  return stepIndex % 2 === 0
    ? pairEighth * clampedSwing
    : pairEighth * (1 - clampedSwing);
}

/** Resolves the dynamic arrangement section for a given 4-bar cycle index (`0, 1, 2...`). */
export function getSectionForCycle(cycleIndex: number): ArrangementSection {
  if (cycleIndex <= 0) {
    return 'intro';
  }
  const loopBody = ARRANGEMENT_FLOW.slice(1); // bassEntry -> fullGroove -> fullGroove -> atmosphericBreak -> reprise
  return loopBody[(cycleIndex - 1) % loopBody.length];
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

    const damp = 0.42 - 0.28 * progress;
    lpL += damp * (rawL - lpL);
    lpR += damp * (rawR - lpR);

    left[i] = lpL * env * 0.45;
    right[i] = lpR * env * 0.45;
  }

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
 * for scene atmosphere AND short percussive woodblock / brush slices.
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

export interface SequencerStats {
  melodicNotes: number;
  bassNotes: number;
  kickHits: number;
  woodblockHits: number;
  brushHits: number;
  earCandyTriggers: number;
}

interface ActiveThemeSession {
  readonly theme: AmbientThemeSpec;
  readonly busGain: GainNode;
  readonly dryGain: GainNode;
  readonly reverbSendGain: GainNode;
  readonly melodicBus: GainNode;
  readonly delaySendGain: GainNode | null;
  currentBusGain: number;
  schedulerTimerId: ReturnType<typeof setInterval> | null;
  cleanupTimerId: ReturnType<typeof setTimeout> | null;
  /** Sequencer cursor: global 16th-note step counter. */
  globalStep: number;
  /** Audio-clock target timestamp (seconds) for the upcoming globalStep. */
  nextStepAudioTime: number;
  /** Fallback virtual clock (seconds) so fake-timer unit tests advance deterministically even if ctx.currentTime is static. */
  virtualClockSec: number;
  lastObservedCtxTime: number;
  activeMotifIndex: number;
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
 * 100% offline procedural Web Audio API soundtrack engine:
 * - Tempo-based 16th-note swing sequencer (64–86 BPM) with 4-bar chord progressions & 3 motif variations
 * - Warm syncopated triangle + sub-sine bass synthesizer
 * - Minimalist lo-fi percussion (soft pitch-drop sine kick + woodblock/rimshot + soft brush)
 * - Automated arrangement sections (Intro -> Bass Entry -> Full Groove -> Atmospheric Break -> Reprise)
 * - Tempo-synced stereo ping-pong delay, procedural stereo hall reverb, and subtle ear-candy transitions.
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

  private readonly stats: SequencerStats = {
    melodicNotes: 0,
    bassNotes: 0,
    kickHits: 0,
    woodblockHits: 0,
    brushHits: 0,
    earCandyTriggers: 0,
  };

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
    if (this.ctx && this.ctx.state !== 'running') {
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

  public get currentBpm(): number {
    return AMBIENT_THEMES[this.currentThemeId].bpm;
  }

  public get currentCycle(): number {
    if (!this.activeSession) return 0;
    return Math.floor(this.activeSession.globalStep / STEPS_PER_CYCLE);
  }

  public get currentBar(): number {
    if (!this.activeSession) return 0;
    return Math.floor(this.activeSession.globalStep / STEPS_PER_BAR) % BARS_PER_CYCLE;
  }

  public get currentStep(): number {
    if (!this.activeSession) return 0;
    return this.activeSession.globalStep % STEPS_PER_BAR;
  }

  public get currentSection(): ArrangementSection {
    return getSectionForCycle(this.currentCycle);
  }

  public get currentMotifIndex(): number {
    return this.activeSession?.activeMotifIndex ?? 0;
  }

  public get isHiddenPaused(): boolean {
    return this.isPausedByVisibility;
  }

  public get playbackStats(): Readonly<SequencerStats> {
    return { ...this.stats };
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
   * performing a smooth ~1.5s crossfade into the new tempo, progression, and soundscape.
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

  /** Triggers an immediate arpeggiated phrase on the active theme (also useful for deterministic tests). */
  public triggerPhraseNow(): number {
    if (!this.ctx || !this.activeSession || this.activeSession.disposed) {
      return 0;
    }
    return this.playImmediateChordPhrase(this.activeSession);
  }

  /** Triggers one of the subtle transition ear-candy micro-effects on the active theme. */
  public triggerEarCandyNow(preferredKind?: EarCandyKind): EarCandyKind | null {
    if (!this.ctx || !this.activeSession || this.activeSession.disposed) {
      return null;
    }
    const barIdx =
      Math.floor(this.activeSession.globalStep / STEPS_PER_BAR) % BARS_PER_CYCLE;
    const chord = this.activeSession.theme.progression[barIdx];
    return this.scheduleEarCandy(
      this.activeSession,
      chord,
      this.ctx.currentTime + 0.02,
      preferredKind
    );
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
      wetGain.gain.setValueAtTime(0.88, ctx.currentTime);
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

    if (this.activeSession && this.activeSession.schedulerTimerId !== null) {
      clearInterval(this.activeSession.schedulerTimerId);
      this.activeSession.schedulerTimerId = null;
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
      if (
        this.enabled &&
        this.isPausedByVisibility &&
        !this.isDisposed &&
        ctxRef.state === 'running'
      ) {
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

    if (this.ctx.state !== 'running') {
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

    if (!this.activeSession || this.activeSession.disposed) {
      this.activeSession = this.startThemeSession(
        AMBIENT_THEMES[this.currentThemeId],
        START_FADE_SECONDS
      );
    } else if (this.activeSession.schedulerTimerId === null) {
      const effectiveNow = Math.max(now, this.activeSession.virtualClockSec);
      this.activeSession.lastObservedCtxTime = now;
      this.activeSession.nextStepAudioTime = effectiveNow + 0.05;
      this.startSequencerClock(this.activeSession);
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

    const melodicBus = ctx.createGain();
    melodicBus.gain.setValueAtTime(1, now);
    melodicBus.connect(busGain);

    const session: ActiveThemeSession = {
      theme,
      busGain,
      dryGain,
      reverbSendGain,
      melodicBus,
      delaySendGain: null,
      currentBusGain: 1,
      schedulerTimerId: null,
      cleanupTimerId: null,
      globalStep: 0,
      nextStepAudioTime: now + 0.04,
      virtualClockSec: now,
      lastObservedCtxTime: now,
      activeMotifIndex: 0,
      lastVoicingIndex: -1,
      disposed: false,
      stopCallbacks: [],
    };

    const delaySend = this.attachStereoPingPongDelay(session);
    (session as { delaySendGain: GainNode | null }).delaySendGain = delaySend;

    this.attachAtmosphereLayer(session);
    if (theme.drone) {
      this.attachContinuousDroneOrPad(session, theme.drone);
    }

    if (!this.isPausedByVisibility) {
      this.startSequencerClock(session);
    }

    return session;
  }

  /**
   * Builds a tempo-synced Stereo Ping-Pong Delay bus (`delayL` <-> `delayR`) with warm
   * low-pass feedback damping so melodic notes & ear candy bounce gently across L/R.
   * Gracefully no-ops if `createDelay` is absent in an ultra-minimal test mock.
   */
  private attachStereoPingPongDelay(session: ActiveThemeSession): GainNode | null {
    if (!this.ctx || typeof this.ctx.createDelay !== 'function') {
      return null;
    }
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const { theme } = session;

    const sixteenthSec = 60 / theme.bpm / 4;
    const echoSec = Math.min(1.15, Math.max(0.16, sixteenthSec * theme.delaySteps));

    const sendGain = ctx.createGain();
    sendGain.gain.setValueAtTime(theme.delaySend, now);
    session.melodicBus.connect(sendGain);

    const dampFilter = ctx.createBiquadFilter();
    dampFilter.type = 'lowpass';
    dampFilter.frequency.setValueAtTime(1850, now);
    dampFilter.Q.setValueAtTime(0.6, now);

    const delayL = ctx.createDelay(1.5);
    delayL.delayTime.setValueAtTime(echoSec, now);

    const delayR = ctx.createDelay(1.5);
    delayR.delayTime.setValueAtTime(echoSec, now);

    const fbLtoR = ctx.createGain();
    fbLtoR.gain.setValueAtTime(theme.delayFeedback, now);

    const fbRtoL = ctx.createGain();
    fbRtoL.gain.setValueAtTime(theme.delayFeedback * 0.84, now);

    const wetOut = ctx.createGain();
    wetOut.gain.setValueAtTime(0.72, now);

    sendGain.connect(dampFilter);
    dampFilter.connect(delayL);
    delayL.connect(fbLtoR);
    fbLtoR.connect(delayR);
    delayR.connect(fbRtoL);
    fbRtoL.connect(dampFilter);

    const panners: AudioNode[] = [];
    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      panL.pan.setValueAtTime(-0.68, now);
      const panR = ctx.createStereoPanner();
      panR.pan.setValueAtTime(0.68, now);

      delayL.connect(panL);
      panL.connect(wetOut);
      delayR.connect(panR);
      panR.connect(wetOut);
      panners.push(panL, panR);
    } else {
      delayL.connect(wetOut);
      delayR.connect(wetOut);
    }

    wetOut.connect(session.busGain);

    session.stopCallbacks.push(() => {
      sendGain.disconnect();
      dampFilter.disconnect();
      delayL.disconnect();
      delayR.disconnect();
      fbLtoR.disconnect();
      fbRtoL.disconnect();
      for (const p of panners) {
        p.disconnect();
      }
      wetOut.disconnect();
    });

    return sendGain;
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

  /**
   * Lookahead Web Audio sequencer clock:
   * Uses hardware `ctx.currentTime` in live browsers for sample-accurate swing timing,
   * while seamlessly advancing `virtualClockSec` when `ctx.currentTime` is static in fake-timer tests.
   */
  private startSequencerClock(session: ActiveThemeSession): void {
    if (session.disposed || this.isDisposed) return;
    if (session.schedulerTimerId !== null) {
      clearInterval(session.schedulerTimerId);
    }

    // Schedule initial downbeat window immediately so pressing ON blooms without lag
    this.tickSequencer(session, 0);

    session.schedulerTimerId = setInterval(() => {
      if (
        session.disposed ||
        this.isDisposed ||
        !this.enabled ||
        this.isPausedByVisibility
      ) {
        return;
      }
      this.tickSequencer(session, SCHEDULER_INTERVAL_MS / 1000);
    }, SCHEDULER_INTERVAL_MS);
  }

  private tickSequencer(session: ActiveThemeSession, elapsedTimerSec: number): void {
    if (!this.ctx || session.disposed) return;
    const ctxNow = this.ctx.currentTime;

    if (ctxNow > session.lastObservedCtxTime) {
      session.lastObservedCtxTime = ctxNow;
      session.virtualClockSec = Math.max(session.virtualClockSec, ctxNow);
    } else if (elapsedTimerSec > 0) {
      session.virtualClockSec += elapsedTimerSec;
    }

    const effectiveNow = Math.max(ctxNow, session.virtualClockSec);
    // Prevent note bursts if context resumed after a long stall
    if (effectiveNow - session.nextStepAudioTime > 1.2) {
      session.nextStepAudioTime = effectiveNow + 0.03;
    }

    while (session.nextStepAudioTime <= effectiveNow + SCHEDULER_LOOKAHEAD_SEC) {
      const stepPlayTime = Math.max(ctxNow + 0.005, session.nextStepAudioTime);

      this.scheduleSequencerStep(session, session.globalStep, stepPlayTime);

      const stepInBar = session.globalStep % STEPS_PER_BAR;
      const stepDur = getSwungStepDurationSec(
        session.theme.bpm,
        session.theme.swing,
        stepInBar
      );
      session.nextStepAudioTime += stepDur;
      session.globalStep += 1;
    }
  }

  /**
   * Executes one 16th-note step (`globalStep`) across the 4-bar chord progression,
   * dynamic arrangement section, melodic motif, bassline, lo-fi percussion, and ear candy.
   */
  private scheduleSequencerStep(
    session: ActiveThemeSession,
    globalStep: number,
    playTime: number
  ): void {
    const { theme } = session;
    const cycleIndex = Math.floor(globalStep / STEPS_PER_CYCLE);
    const stepInCycle = globalStep % STEPS_PER_CYCLE;
    const barIndex = Math.floor(stepInCycle / STEPS_PER_BAR); // 0..3
    const stepInBar = stepInCycle % STEPS_PER_BAR; // 0..15
    const isTurnaroundBar = barIndex === BARS_PER_CYCLE - 1;

    // At the start of each new 4-bar cycle (after cycle 0), rotate to a non-repeating motif variation
    if (stepInCycle === 0 && cycleIndex > 0) {
      const totalMotifs = theme.motifs.length;
      const offset = 1 + Math.floor(this.rng() * (totalMotifs - 1));
      session.activeMotifIndex = (session.activeMotifIndex + offset) % totalMotifs;
    }

    const section = getSectionForCycle(cycleIndex);
    const chord = theme.progression[barIndex];
    const nextChord = theme.progression[(barIndex + 1) % BARS_PER_CYCLE];
    const baseSixteenthSec = 60 / theme.bpm / 4;

    // 1. Melodic / Arpeggio Motif Layer (plays across all sections, airier in atmosphericBreak)
    const motif = theme.motifs[session.activeMotifIndex];
    for (const evt of motif) {
      if (evt.step !== stepInBar) continue;
      // During atmospheric break, gently thin busy inner 16ths while keeping downbeats & color tones
      if (
        section === 'atmosphericBreak' &&
        stepInBar % 4 !== 0 &&
        this.rng() < 0.35
      ) {
        continue;
      }

      const gate = evt.gate ?? 1.0;
      const shift =
        (evt.semitoneShift ?? 0) +
        (section === 'atmosphericBreak' && stepInBar >= 8 && evt.degrees.length === 1
          ? 12
          : 0);

      evt.degrees.forEach((degIdx, voiceIdx) => {
        const clampedIdx = Math.min(chord.notes.length - 1, Math.max(0, degIdx));
        const midi = chord.notes[clampedIdx] + shift;
        const humanVel =
          evt.velocity *
          (0.9 + this.rng() * 0.18) *
          (section === 'intro' ? 0.92 : 1.0);
        // Tiny strum spread (14ms per chord tone) when playing 2-3 note piano chords
        const strumOffset = voiceIdx * 0.014;
        this.triggerMelodicVoice(
          session,
          midi,
          playTime + strumOffset,
          humanVel,
          gate
        );
      });
    }

    // Subtle Bar-4 melodic turnaround answer on step 15
    if (isTurnaroundBar && stepInBar === 15 && this.rng() < 0.45) {
      const topMidi = chord.shimmerNotes[0];
      this.triggerMelodicVoice(session, topMidi, playTime, 0.56, 0.85);
    }

    // 2. Warm Syncopated Bass Layer (enters on bassEntry, fullGroove, reprise; soft root bloom on atmosphericBreak)
    if (section === 'atmosphericBreak') {
      if (stepInBar === 0 && barIndex % 2 === 0) {
        this.triggerBassVoice(
          session,
          chord.bassRootMidi,
          playTime,
          0.62,
          baseSixteenthSec * 10
        );
      }
    } else if (section !== 'intro') {
      const bassPattern =
        section === 'bassEntry' ? theme.bassPatternSparse : theme.bassPatternGroove;
      for (const bEvt of bassPattern) {
        if (bEvt.step !== stepInBar) continue;
        if (bEvt.turnaroundOnly && !isTurnaroundBar) continue;

        const bassMidi = this.resolveBassMidi(bEvt.role, chord, nextChord);
        const durSec = Math.max(0.14, bEvt.durationSteps * baseSixteenthSec * 0.92);
        const vel = bEvt.velocity * (0.92 + this.rng() * 0.14);
        this.triggerBassVoice(session, bassMidi, playTime, vel, durSec);
      }
    }

    // 3. Discreet Lo-Fi / Minimalist Percussion Layer (active in fullGroove & reprise; silent in intro, bassEntry & atmosphericBreak)
    if (section === 'fullGroove' || section === 'reprise') {
      const sectionDrumScale = section === 'reprise' ? 0.9 : 1.0;
      for (const pEvt of theme.percussionPattern) {
        if (pEvt.step !== stepInBar) continue;
        if (pEvt.turnaroundOnly && !isTurnaroundBar) continue;
        if (pEvt.probability !== undefined && this.rng() > pEvt.probability) continue;

        const vel =
          pEvt.velocity *
          theme.drumGain *
          sectionDrumScale *
          (0.9 + this.rng() * 0.16);
        switch (pEvt.kind) {
          case 'kick':
            this.triggerSoftKick(session, playTime, vel);
            break;
          case 'woodblock':
            this.triggerWoodblockRim(session, playTime, vel);
            break;
          case 'brush':
            this.triggerSoftBrush(session, playTime, vel);
            break;
        }
      }
    }

    // 4. Rare "Ear Candy" Micro-Effects at Phrase / 4-Bar Cycle Transitions
    if (isTurnaroundBar && stepInBar === 12 && this.rng() < 0.72) {
      // Pre-transition swell or crystalline shimmer leading into the next 4-bar cycle
      const kind: EarCandyKind =
        section === 'atmosphericBreak' || this.rng() < 0.45
          ? 'reverseSwell'
          : this.rng() < 0.55
            ? 'harpCascade'
            : 'crystalHarmonics';
      this.scheduleEarCandy(session, nextChord, playTime, kind);
    } else if (stepInCycle === 0 && cycleIndex > 0 && section === 'atmosphericBreak') {
      // Welcoming celestial harp cascade when dropping into the atmospheric break
      this.scheduleEarCandy(session, chord, playTime + 0.03, 'harpCascade');
    }
  }

  private resolveBassMidi(
    role: BassPitchRole,
    chord: ThemeChordSpec,
    nextChord: ThemeChordSpec
  ): number {
    switch (role) {
      case 'root':
        return chord.bassRootMidi;
      case 'fifth':
        return chord.bassFifthMidi;
      case 'octave':
        return chord.bassRootMidi + 12;
      case 'approach': {
        const diff = nextChord.bassRootMidi - chord.bassRootMidi;
        if (diff > 0) return nextChord.bassRootMidi - 2;
        if (diff < 0) return nextChord.bassRootMidi + 2;
        return chord.bassFifthMidi;
      }
    }
  }

  private playImmediateChordPhrase(session: ActiveThemeSession): number {
    if (!this.ctx || session.disposed) return 0;
    const { theme } = session;
    const count = theme.progression.length;

    let chordIdx = Math.floor(this.rng() * count);
    if (count > 1 && chordIdx === session.lastVoicingIndex) {
      chordIdx = (chordIdx + 1) % count;
    }
    session.lastVoicingIndex = chordIdx;

    const chord = theme.progression[chordIdx];
    const now = this.ctx.currentTime + 0.02;
    const notesToPlay = chord.notes.slice(0, 4);
    notesToPlay.forEach((midi, idx) => {
      this.triggerMelodicVoice(session, midi, now + idx * 0.24, 0.88, 1.0);
    });
    return notesToPlay.length;
  }

  /**
   * Warm dual-oscillator melodic/piano/celesta voice (`sine` + detuned `triangle`)
   * routed through a per-voice low-pass filter into `melodicBus` (ping-pong delay + reverb + dry).
   */
  private triggerMelodicVoice(
    session: ActiveThemeSession,
    midiNote: number,
    startTime: number,
    velocityScale: number,
    gateScale: number
  ): void {
    if (!this.ctx || session.disposed) return;
    const ctx = this.ctx;
    const { theme } = session;

    const releaseSec = Math.max(0.35, theme.releaseSec * gateScale);
    const attackEnd = startTime + theme.attackSec;
    const endTime = attackEnd + releaseSec;
    const peakGain = theme.voiceGain * velocityScale;

    const baseFreq = midiToFrequency(midiNote);
    const triFreq = midiToFrequency(midiNote + theme.triangleSemitoneOffset);
    const microJitterCents = (this.rng() - 0.5) * 3;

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

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(0.7, startTime);
    filter.frequency.setValueAtTime(theme.filterPeakHz, startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(90, theme.filterSustainHz),
      startTime + theme.attackSec + releaseSec * 0.65
    );

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, startTime);
    envGain.gain.linearRampToValueAtTime(peakGain, attackEnd);
    envGain.gain.exponentialRampToValueAtTime(
      0.00015,
      Math.max(attackEnd + 0.04, endTime - 0.03)
    );
    envGain.gain.linearRampToValueAtTime(0, endTime);

    oscSine.connect(filter);
    oscTri.connect(triGain);
    triGain.connect(filter);
    filter.connect(envGain);
    envGain.connect(session.melodicBus);

    oscSine.start(startTime);
    oscTri.start(startTime);
    oscSine.stop(endTime + 0.04);
    oscTri.stop(endTime + 0.04);

    this.stats.melodicNotes += 1;

    let cleaned = false;
    oscSine.onended = () => {
      if (cleaned) return;
      cleaned = true;
      oscSine.disconnect();
      oscTri.disconnect();
      triGain.disconnect();
      filter.disconnect();
      envGain.disconnect();
    };
  }

  /**
   * Warm rhythmic bass synthesizer: `triangle` body + sub-`sine` fundamental through a
   * smooth low-pass filter envelope (centered, dry/clean low end).
   */
  private triggerBassVoice(
    session: ActiveThemeSession,
    midiNote: number,
    startTime: number,
    velocityScale: number,
    durationSec: number
  ): void {
    if (!this.ctx || session.disposed) return;
    const ctx = this.ctx;
    const { theme } = session;

    const attackSec = 0.018;
    const attackEnd = startTime + attackSec;
    const endTime = startTime + Math.max(0.14, durationSec);
    const peakGain = theme.bassGain * velocityScale;

    const mainFreq = midiToFrequency(midiNote);
    const subMidi = midiNote >= 48 ? midiNote - 12 : midiNote;
    const subFreq = midiToFrequency(subMidi);

    const oscTri = ctx.createOscillator();
    oscTri.type = 'triangle';
    oscTri.frequency.setValueAtTime(mainFreq, startTime);
    oscTri.detune.setValueAtTime(2.5, startTime);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(subFreq, startTime);

    const triLevel = ctx.createGain();
    triLevel.gain.setValueAtTime(0.62, startTime);

    const subLevel = ctx.createGain();
    subLevel.gain.setValueAtTime(0.75, startTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.1, startTime);
    filter.frequency.setValueAtTime(430, startTime);
    filter.frequency.exponentialRampToValueAtTime(
      155,
      Math.max(attackEnd + 0.04, endTime)
    );

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, startTime);
    envGain.gain.linearRampToValueAtTime(peakGain, attackEnd);
    envGain.gain.exponentialRampToValueAtTime(
      0.0002,
      Math.max(attackEnd + 0.03, endTime - 0.025)
    );
    envGain.gain.linearRampToValueAtTime(0, endTime);

    oscTri.connect(triLevel);
    triLevel.connect(filter);
    oscSub.connect(subLevel);
    subLevel.connect(filter);
    filter.connect(envGain);
    envGain.connect(session.busGain);

    oscTri.start(startTime);
    oscSub.start(startTime);
    oscTri.stop(endTime + 0.03);
    oscSub.stop(endTime + 0.03);

    this.stats.bassNotes += 1;

    let cleaned = false;
    oscTri.onended = () => {
      if (cleaned) return;
      cleaned = true;
      oscTri.disconnect();
      oscSub.disconnect();
      triLevel.disconnect();
      subLevel.disconnect();
      filter.disconnect();
      envGain.disconnect();
    };
  }

  /** Soft lo-fi kick drum: sinusoidal pitch-drop `105 Hz` -> `42 Hz` through warm low-pass. */
  private triggerSoftKick(
    session: ActiveThemeSession,
    startTime: number,
    velocity: number
  ): void {
    if (!this.ctx || session.disposed) return;
    const ctx = this.ctx;
    const endTime = startTime + 0.23;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.11);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(210, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.062 * velocity, startTime + 0.006);
    env.gain.exponentialRampToValueAtTime(0.00015, endTime - 0.02);
    env.gain.linearRampToValueAtTime(0, endTime);

    osc.connect(filter);
    filter.connect(env);
    env.connect(session.busGain);

    osc.start(startTime);
    osc.stop(endTime + 0.02);

    this.stats.kickHits += 1;

    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      env.disconnect();
    };
  }

  /** Warm lo-fi woodblock / rimshot: band-pass filtered noise impulse + woody triangle ping. */
  private triggerWoodblockRim(
    session: ActiveThemeSession,
    startTime: number,
    velocity: number
  ): void {
    if (!this.ctx || !this.sharedNoiseBuffer || session.disposed) return;
    const ctx = this.ctx;
    const endTime = startTime + 0.055;

    const noise = ctx.createBufferSource();
    noise.buffer = this.sharedNoiseBuffer;
    const maxOffset = Math.max(0, this.sharedNoiseBuffer.duration - 0.1);
    const sliceOffset = this.rng() * maxOffset;

    const bpFilter = ctx.createBiquadFilter();
    bpFilter.type = 'bandpass';
    bpFilter.frequency.setValueAtTime(1080 + this.rng() * 180, startTime);
    bpFilter.Q.setValueAtTime(4.2, startTime);

    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(680, startTime);
    bodyOsc.frequency.exponentialRampToValueAtTime(420, startTime + 0.028);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.35, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.028 * velocity, startTime + 0.003);
    env.gain.exponentialRampToValueAtTime(0.00015, endTime - 0.008);
    env.gain.linearRampToValueAtTime(0, endTime);

    noise.connect(bpFilter);
    bpFilter.connect(env);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(env);
    env.connect(session.busGain);

    noise.start(startTime, sliceOffset, 0.05);
    bodyOsc.start(startTime);
    bodyOsc.stop(endTime + 0.01);

    this.stats.woodblockHits += 1;

    bodyOsc.onended = () => {
      noise.disconnect();
      bpFilter.disconnect();
      bodyOsc.disconnect();
      bodyGain.disconnect();
      env.disconnect();
    };
  }

  /** Soft brush / shaker accent: feathered band-pass noise whisper. */
  private triggerSoftBrush(
    session: ActiveThemeSession,
    startTime: number,
    velocity: number
  ): void {
    if (!this.ctx || !this.sharedNoiseBuffer || session.disposed) return;
    const ctx = this.ctx;
    const endTime = startTime + 0.075;

    const noise = ctx.createBufferSource();
    noise.buffer = this.sharedNoiseBuffer;
    const maxOffset = Math.max(0, this.sharedNoiseBuffer.duration - 0.12);
    const sliceOffset = this.rng() * maxOffset;

    const bpFilter = ctx.createBiquadFilter();
    bpFilter.type = 'bandpass';
    bpFilter.frequency.setValueAtTime(2950 + this.rng() * 450, startTime);
    bpFilter.Q.setValueAtTime(1.5, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.016 * velocity, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.00015, endTime - 0.01);
    env.gain.linearRampToValueAtTime(0, endTime);

    noise.connect(bpFilter);
    bpFilter.connect(env);
    env.connect(session.busGain);

    noise.start(startTime, sliceOffset, 0.08);

    this.stats.brushHits += 1;

    noise.onended = () => {
      noise.disconnect();
      bpFilter.disconnect();
      env.disconnect();
    };
  }

  /**
   * Subtle transition micro-effects ("ear candy"):
   * - `harpCascade`: delicate high harp/celesta upward arpeggio into stereo ping-pong delay
   * - `reverseSwell`: reversed-envelope warm pad bloom washing into the stereo reverb
   * - `crystalHarmonics`: pure octave + twelfth bell harmonics
   */
  private scheduleEarCandy(
    session: ActiveThemeSession,
    chord: ThemeChordSpec,
    startTime: number,
    preferredKind?: EarCandyKind
  ): EarCandyKind {
    const kinds: readonly EarCandyKind[] = [
      'harpCascade',
      'reverseSwell',
      'crystalHarmonics',
    ];
    const kind =
      preferredKind ?? kinds[Math.floor(this.rng() * kinds.length)];

    this.stats.earCandyTriggers += 1;

    switch (kind) {
      case 'harpCascade':
        this.playHarpCascade(session, chord, startTime);
        break;
      case 'reverseSwell':
        this.playReverseReverbSwell(session, chord, startTime);
        break;
      case 'crystalHarmonics':
        this.playCrystalHarmonics(session, chord, startTime);
        break;
    }

    return kind;
  }

  private playHarpCascade(
    session: ActiveThemeSession,
    chord: ThemeChordSpec,
    startTime: number
  ): void {
    if (!this.ctx || session.disposed) return;
    const ctx = this.ctx;

    chord.shimmerNotes.forEach((midi, idx) => {
      const t0 = startTime + idx * 0.068;
      const tEnd = t0 + 2.3;
      const freq = midiToFrequency(midi);

      const oscSine = ctx.createOscillator();
      oscSine.type = 'sine';
      oscSine.frequency.setValueAtTime(freq, t0);

      const oscTri = ctx.createOscillator();
      oscTri.type = 'triangle';
      oscTri.frequency.setValueAtTime(freq * 2, t0);
      oscTri.detune.setValueAtTime(6, t0);

      const triMix = ctx.createGain();
      triMix.gain.setValueAtTime(0.2, t0);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3300, t0);
      lp.frequency.exponentialRampToValueAtTime(1250, tEnd);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.022, t0 + 0.014);
      env.gain.exponentialRampToValueAtTime(0.00015, tEnd - 0.03);
      env.gain.linearRampToValueAtTime(0, tEnd);

      oscSine.connect(lp);
      oscTri.connect(triMix);
      triMix.connect(lp);
      lp.connect(env);
      env.connect(session.melodicBus);

      oscSine.start(t0);
      oscTri.start(t0);
      oscSine.stop(tEnd + 0.03);
      oscTri.stop(tEnd + 0.03);

      oscSine.onended = () => {
        oscSine.disconnect();
        oscTri.disconnect();
        triMix.disconnect();
        lp.disconnect();
        env.disconnect();
      };
    });
  }

  private playReverseReverbSwell(
    session: ActiveThemeSession,
    chord: ThemeChordSpec,
    startTime: number
  ): void {
    if (!this.ctx || session.disposed) return;
    const ctx = this.ctx;

    const swellDur = 0.95;
    const tailDur = 0.14;
    const peakTime = startTime + swellDur;
    const endTime = peakTime + tailDur;

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(midiToFrequency(chord.notes[1]), startTime);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(midiToFrequency(chord.shimmerNotes[0]), startTime);
    oscB.detune.setValueAtTime(-5, startTime);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, startTime);
    lp.frequency.exponentialRampToValueAtTime(1950, peakTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(0.026, peakTime);
    env.gain.linearRampToValueAtTime(0, endTime);

    oscA.connect(lp);
    oscB.connect(lp);
    lp.connect(env);
    // Feed directly into reverb send + ping-pong melodic bus for lush spatial wash
    env.connect(session.reverbSendGain);
    env.connect(session.melodicBus);

    oscA.start(startTime);
    oscB.start(startTime);
    oscA.stop(endTime + 0.03);
    oscB.stop(endTime + 0.03);

    oscA.onended = () => {
      oscA.disconnect();
      oscB.disconnect();
      lp.disconnect();
      env.disconnect();
    };
  }

  private playCrystalHarmonics(
    session: ActiveThemeSession,
    chord: ThemeChordSpec,
    startTime: number
  ): void {
    if (!this.ctx || session.disposed) return;
    const ctx = this.ctx;

    const baseMidi = chord.shimmerNotes[0];
    const intervals = [0, 7]; // Pure crystalline fifth in upper shimmer octave
    intervals.forEach((semi, idx) => {
      const t0 = startTime + idx * 0.11;
      const tEnd = t0 + 2.8;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFrequency(baseMidi + semi), t0);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.019, t0 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.00015, tEnd - 0.03);
      env.gain.linearRampToValueAtTime(0, tEnd);

      osc.connect(env);
      env.connect(session.melodicBus);

      osc.start(t0);
      osc.stop(tEnd + 0.03);

      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
      };
    });
  }

  private crossfadeOutSession(session: ActiveThemeSession, fadeSec: number): void {
    if (session.disposed) return;
    session.disposed = true;

    if (session.schedulerTimerId !== null) {
      clearInterval(session.schedulerTimerId);
      session.schedulerTimerId = null;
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
    if (session.schedulerTimerId !== null) {
      clearInterval(session.schedulerTimerId);
      session.schedulerTimerId = null;
    }
    if (session.cleanupTimerId !== null) {
      clearTimeout(session.cleanupTimerId);
      session.cleanupTimerId = null;
    }
    for (const stopFn of session.stopCallbacks) {
      stopFn();
    }
    session.stopCallbacks.length = 0;
    session.melodicBus.disconnect();
    session.busGain.disconnect();
    session.dryGain.disconnect();
    session.reverbSendGain.disconnect();
  }
}
