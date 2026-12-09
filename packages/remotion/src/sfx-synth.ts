import type { SfxName } from './transitions';

/**
 * The transition sound effects, synthesised in code (like the built-in music), so they need no
 * downloads and carry no licence terms. `pnpm --filter @autozenly/remotion sfx` writes them to
 * sfx/*.wav; the renderer serves those files. Seeded noise keeps every build byte-identical.
 */

export const SFX_SAMPLE_RATE = 44_100;

/** Small seeded PRNG (mulberry32), returning white noise in -1..1. */
function noise(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** A resonant band-pass (state-variable filter) whose centre frequency can move every sample. */
function bandPass(q: number) {
  let low = 0;
  let band = 0;
  return (x: number, freq: number) => {
    const f = 2 * Math.sin((Math.PI * Math.min(freq, SFX_SAMPLE_RATE / 6)) / SFX_SAMPLE_RATE);
    low += f * band;
    const high = x - low - q * band;
    band += f * high;
    return band;
  };
}

/** Rises over `attack` of the length, then falls smoothly to silence. */
function envelope(p: number, attack: number, curve = 2): number {
  if (p < attack) return Math.sin((p / attack) * (Math.PI / 2)) ** 2;
  return (1 - (p - attack) / (1 - attack)) ** curve;
}

function whoosh(n: number): Float32Array {
  const out = new Float32Array(n);
  const rnd = noise(1);
  const bp = bandPass(0.55);
  for (let i = 0; i < n; i++) {
    const p = i / n;
    // The pitch climbs as it passes, then drops away: 350 Hz → 2.4 kHz → 700 Hz.
    const freq =
      p < 0.35 ? 350 + (2400 - 350) * (p / 0.35) : 2400 - (2400 - 700) * ((p - 0.35) / 0.65);
    out[i] = bp(rnd(), freq) * envelope(p, 0.35, 2.2);
  }
  return out;
}

function swish(n: number): Float32Array {
  const out = new Float32Array(n);
  const rnd = noise(2);
  const bp = bandPass(0.7);
  for (let i = 0; i < n; i++) {
    const p = i / n;
    const freq = 2200 + 4200 * p;
    out[i] = bp(rnd(), freq) * envelope(p, 0.18, 2.8);
  }
  return out;
}

function pop(n: number): Float32Array {
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n;
    // A short bubble-like blip: the pitch falls quickly from 900 Hz to 260 Hz.
    const freq = 260 + 640 * Math.exp(-p * 9);
    phase += (2 * Math.PI * freq) / SFX_SAMPLE_RATE;
    const env = Math.min(1, i / (SFX_SAMPLE_RATE * 0.003)) * Math.exp(-p * 7);
    out[i] = Math.sin(phase) * env;
  }
  return out;
}

function tick(n: number): Float32Array {
  const out = new Float32Array(n);
  const rnd = noise(3);
  const bp = bandPass(1.2);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n;
    // A soft woody click: a quick high blip with a breath of filtered noise on its attack.
    const freq = 1400 + 600 * Math.exp(-p * 12);
    phase += (2 * Math.PI * freq) / SFX_SAMPLE_RATE;
    const env = Math.min(1, i / (SFX_SAMPLE_RATE * 0.002)) * Math.exp(-p * 9);
    out[i] = (0.8 * Math.sin(phase) + 0.35 * bp(rnd(), 3000) * Math.exp(-p * 20)) * env;
  }
  return out;
}

const MAKERS: Record<SfxName, { seconds: number; make: (n: number) => Float32Array }> = {
  whoosh: { seconds: 0.55, make: whoosh },
  swish: { seconds: 0.32, make: swish },
  pop: { seconds: 0.18, make: pop },
  tick: { seconds: 0.07, make: tick },
};

/** Scales to a -3 dBFS peak and fades the last 5 ms, so there is no click at the end. */
function finish(samples: Float32Array): Float32Array {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const gain = peak > 0 ? 0.708 / peak : 0;
  const fade = Math.floor(SFX_SAMPLE_RATE * 0.005);
  return samples.map((s, i) => s * gain * Math.min(1, (samples.length - 1 - i) / fade));
}

/** The effect's samples, -1..1. */
export function synthSfx(name: SfxName): Float32Array {
  const { seconds, make } = MAKERS[name];
  return finish(make(Math.round(seconds * SFX_SAMPLE_RATE)));
}

/** A mono 16-bit PCM WAV file. */
export function wavBytes(samples: Float32Array, sampleRate = SFX_SAMPLE_RATE): Uint8Array {
  const data = samples.length * 2;
  const buf = new ArrayBuffer(44 + data);
  const v = new DataView(buf);
  const ascii = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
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
  samples.forEach((s, i) => {
    v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true);
  });
  return new Uint8Array(buf);
}
