/**
 * Built-in background tracks, synthesised in code so every video has music with no downloads and
 * no licence questions. Each mood is a short loop of whole bars; note tails wrap around the end,
 * so the loop has no seam. Real tracks from a music library replace these when present.
 */

export const SYNTH_VERSION = 'synth-v1';
export const SAMPLE_RATE = 22_050;

export type SynthMood = 'calm' | 'upbeat' | 'inspiring' | 'tech';

type Arrangement = {
  bpm: number;
  /** Bars each chord lasts. */
  barsPerChord: number;
  /** MIDI notes, lowest first. */
  chords: number[][];
  /** Repeats of the chord list in the loop. */
  cycles: number;
  pad: number;
  /** Pluck pattern: steps per beat and the chord-tone index for each step (-1 = rest). */
  arp?: { stepsPerBeat: number; pattern: number[]; octave: number; amp: number; bright: boolean };
  bass?: { amp: number; stepsPerBeat: number; pattern: number[] };
  kick?: { amp: number; beats: number[] };
  hat?: { amp: number; stepsPerBeat: number; pattern: number[] };
};

const ARRANGEMENTS: Record<SynthMood, Arrangement> = {
  calm: {
    bpm: 72,
    barsPerChord: 2,
    // Cmaj7, Am7, Fmaj7, G6
    chords: [
      [48, 55, 59, 64],
      [45, 52, 55, 60],
      [41, 48, 52, 57],
      [43, 50, 55, 59],
    ],
    cycles: 1,
    pad: 0.11,
    arp: {
      stepsPerBeat: 2,
      pattern: [0, 2, 1, 3, 2, 1, 3, -1],
      octave: 24,
      amp: 0.07,
      bright: false,
    },
  },
  inspiring: {
    bpm: 88,
    barsPerChord: 2,
    // Bm, G, D, A
    chords: [
      [47, 54, 59, 62],
      [43, 50, 55, 59],
      [50, 54, 57, 62],
      [45, 52, 57, 61],
    ],
    cycles: 1,
    pad: 0.1,
    arp: { stepsPerBeat: 1, pattern: [0, 1, 2, 1], octave: 12, amp: 0.11, bright: false },
    bass: { amp: 0.16, stepsPerBeat: 1, pattern: [1, 0, 1, 0] },
    kick: { amp: 0.22, beats: [0, 2] },
  },
  upbeat: {
    bpm: 112,
    barsPerChord: 1,
    // G, D, Em, C
    chords: [
      [55, 59, 62],
      [50, 54, 57],
      [52, 55, 59],
      [48, 52, 55],
    ],
    cycles: 2,
    pad: 0.06,
    arp: {
      stepsPerBeat: 2,
      pattern: [-1, 0, -1, 1, -1, 2, -1, 1],
      octave: 12,
      amp: 0.1,
      bright: false,
    },
    bass: { amp: 0.15, stepsPerBeat: 2, pattern: [1, 0, 1, 1, 1, 0, 1, 1] },
    kick: { amp: 0.3, beats: [0, 1, 2, 3] },
    hat: { amp: 0.035, stepsPerBeat: 2, pattern: [0, 1, 0, 1, 0, 1, 0, 1] },
  },
  tech: {
    bpm: 100,
    barsPerChord: 2,
    // Am, F, C, G
    chords: [
      [45, 52, 57, 60],
      [41, 48, 53, 57],
      [48, 52, 55, 60],
      [43, 50, 55, 59],
    ],
    cycles: 1,
    pad: 0.06,
    arp: {
      stepsPerBeat: 4,
      pattern: [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 2],
      octave: 12,
      amp: 0.07,
      bright: true,
    },
    bass: { amp: 0.18, stepsPerBeat: 1, pattern: [1, 0, 0, 0] },
    kick: { amp: 0.24, beats: [0, 1, 2, 3] },
    hat: { amp: 0.025, stepsPerBeat: 4, pattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1] },
  },
};

const BEATS_PER_BAR = 4;
const TARGET_RMS = 0.17;
const TAU = Math.PI * 2;

function freq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Small deterministic random source, so every run makes identical bytes. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Loop {
  readonly buf: Float32Array;
  constructor(readonly length: number) {
    this.buf = new Float32Array(length);
  }
  /** Adds a sound starting at `start` seconds; samples past the end wrap to the start. */
  add(start: number, seconds: number, fn: (t: number) => number): void {
    const s0 = Math.round(start * SAMPLE_RATE);
    const n = Math.round(seconds * SAMPLE_RATE);
    for (let i = 0; i < n; i++) {
      const idx = (s0 + i) % this.length;
      this.buf[idx] = (this.buf[idx] as number) + fn(i / SAMPLE_RATE);
    }
  }
}

function pad(f: number, amp: number, hold: number) {
  const attack = 0.6;
  const release = 1.2;
  return (t: number) => {
    const env = t < attack ? t / attack : t < hold ? 1 : Math.max(0, 1 - (t - hold) / release);
    const tone =
      Math.sin(TAU * f * t) +
      0.6 * Math.sin(TAU * f * 1.004 * t) +
      0.25 * Math.sin(TAU * 2 * f * t) +
      0.08 * Math.sin(TAU * 3 * f * t);
    return amp * env * tone * 0.5;
  };
}

function pluck(f: number, amp: number, bright: boolean) {
  const tau = bright ? 0.18 : 0.45;
  const partials = bright ? [1, 0.6, 0.45, 0.3, 0.2] : [1, 0.45, 0.2, 0.08];
  return (t: number) => {
    const attack = Math.min(1, t / 0.004);
    let v = 0;
    for (let k = 0; k < partials.length; k++) {
      const a = partials[k] as number;
      v += a * Math.sin(TAU * f * (k + 1) * t) * Math.exp((-t * (k + 1)) / tau);
    }
    return amp * attack * v;
  };
}

function bass(f: number, amp: number, hold: number) {
  return (t: number) => {
    const env =
      Math.min(1, t / 0.01) *
      (t < hold ? 1 - 0.3 * (t / hold) : Math.max(0, 0.7 - (t - hold) / 0.08));
    return amp * env * (Math.sin(TAU * f * t) + 0.2 * Math.sin(TAU * 2 * f * t));
  };
}

function kick(amp: number) {
  return (t: number) => {
    const f = 45 + 75 * Math.exp(-t / 0.03);
    // Phase of a falling sweep: integral of f over time.
    const phase = TAU * (45 * t + 75 * 0.03 * (1 - Math.exp(-t / 0.03)));
    return amp * Math.sin(phase) * Math.exp(-t / 0.12) * (f > 0 ? 1 : 0);
  };
}

function hat(amp: number, noise: () => number) {
  let prev = 0;
  return (t: number) => {
    const n = noise() * 2 - 1;
    const hp = n - prev; // a cheap high-pass keeps only the hiss
    prev = n;
    return amp * hp * Math.exp(-t / 0.025);
  };
}

/** Renders one mood's loop as mono samples in -1..1. */
export function synthLoop(mood: SynthMood): Float32Array {
  const a = ARRANGEMENTS[mood];
  const beat = 60 / a.bpm;
  const chordSec = a.barsPerChord * BEATS_PER_BAR * beat;
  const chordsInLoop = a.chords.length * a.cycles;
  const loop = new Loop(Math.round(chordsInLoop * chordSec * SAMPLE_RATE));
  const noise = rng(7);

  for (let c = 0; c < chordsInLoop; c++) {
    const chord = a.chords[c % a.chords.length] as number[];
    const t0 = c * chordSec;
    for (const note of chord) loop.add(t0, chordSec + 1.2, pad(freq(note), a.pad, chordSec));

    const beats = a.barsPerChord * BEATS_PER_BAR;
    if (a.arp) {
      const step = beat / a.arp.stepsPerBeat;
      const steps = beats * a.arp.stepsPerBeat;
      for (let s = 0; s < steps; s++) {
        const idx = a.arp.pattern[s % a.arp.pattern.length] as number;
        if (idx < 0) continue;
        const note = (chord[idx % chord.length] as number) + a.arp.octave;
        loop.add(t0 + s * step, 1.5, pluck(freq(note), a.arp.amp, a.arp.bright));
      }
    }
    if (a.bass) {
      const step = beat / a.bass.stepsPerBeat;
      const steps = beats * a.bass.stepsPerBeat;
      const root = (chord[0] as number) - 12;
      for (let s = 0; s < steps; s++) {
        if (!a.bass.pattern[s % a.bass.pattern.length]) continue;
        const hold = step * 0.85;
        loop.add(t0 + s * step, hold + 0.1, bass(freq(root), a.bass.amp, hold));
      }
    }
    for (let b = 0; b < beats; b++) {
      if (a.kick?.beats.includes(b % BEATS_PER_BAR)) loop.add(t0 + b * beat, 0.4, kick(a.kick.amp));
    }
    if (a.hat) {
      const step = beat / a.hat.stepsPerBeat;
      const steps = beats * a.hat.stepsPerBeat;
      for (let s = 0; s < steps; s++) {
        if (a.hat.pattern[s % a.hat.pattern.length])
          loop.add(t0 + s * step, 0.12, hat(a.hat.amp, noise));
      }
    }
  }

  // Warm the sound with a gentle low-pass, run twice round the loop so it settles seamlessly.
  const buf = loop.buf;
  const k = 1 - Math.exp((-TAU * 5000) / SAMPLE_RATE);
  let y = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < buf.length; i++) {
      y += k * ((buf[i] as number) - y);
      if (pass === 1) buf[i] = y;
    }
  }
  // Same loudness for every mood (about -17 LUFS), with a soft clip so kicks never distort.
  let sum = 0;
  for (const v of buf) sum += v * v;
  const rms = Math.sqrt(sum / buf.length);
  const scale = rms > 0 ? TARGET_RMS / rms : 1;
  for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh((buf[i] as number) * scale);
  return buf;
}

/** 16-bit mono PCM WAV. */
export function encodeWav(samples: Float32Array, sampleRate: number = SAMPLE_RATE): Uint8Array {
  const data = samples.length * 2;
  const out = new Uint8Array(44 + data);
  const v = new DataView(out.buffer);
  const ascii = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i);
  };
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + data, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, data, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] as number));
    v.setInt16(44 + i * 2, Math.round(s * 32767), true);
  }
  return out;
}

/** Seconds one pass of a mood's loop lasts. */
export function loopSeconds(mood: SynthMood): number {
  const a = ARRANGEMENTS[mood];
  return (a.chords.length * a.cycles * a.barsPerChord * BEATS_PER_BAR * 60) / a.bpm;
}

/**
 * The mood's loop repeated `repeats` times as one WAV, so the video never has to loop the file
 * (looping in the renderer leaves a short gap at every restart).
 */
export function builtinTrack(mood: SynthMood, repeats = 1): Uint8Array {
  const once = synthLoop(mood);
  const n = Math.max(1, Math.floor(repeats));
  const all = new Float32Array(once.length * n);
  for (let i = 0; i < n; i++) all.set(once, i * once.length);
  return encodeWav(all);
}
