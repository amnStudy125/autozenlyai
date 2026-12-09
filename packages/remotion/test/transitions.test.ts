import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SFX_SAMPLE_RATE, synthSfx, wavBytes } from '../src/sfx-synth';
import {
  ease,
  enterStyle,
  exitStyle,
  planTransitions,
  SFX_FILES,
  SFX_LEAD_FRAMES,
  SFX_VOLUME,
  type SfxName,
  TRANSITION_KINDS,
  TRANSITION_SFX,
} from '../src/transitions';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `s${i + 1}`);

describe('planTransitions', () => {
  it('has no transition into the first scene and one into every other scene', () => {
    const plan = planTransitions(ids(6));
    expect(plan[0]).toBeNull();
    expect(plan.slice(1).every((k) => k && TRANSITION_KINDS.includes(k))).toBe(true);
    expect(planTransitions([])).toEqual([]);
    expect(planTransitions(['only'])).toEqual([null]);
  });

  it('is the same every time for the same storyboard', () => {
    expect(planTransitions(ids(8))).toEqual(planTransitions(ids(8)));
  });

  it('never repeats a transition back to back, and uses every kind in a long video', () => {
    const plan = planTransitions(ids(8)).slice(1);
    for (let i = 1; i < plan.length; i++) expect(plan[i]).not.toBe(plan[i - 1]);
    expect(new Set(plan).size).toBe(TRANSITION_KINDS.length);
  });

  it('varies between storyboards', () => {
    const firsts = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((p) => planTransitions([`${p}1`, `${p}2`])[1]),
    );
    expect(firsts.size).toBeGreaterThan(1);
  });
});

describe('transition styles', () => {
  it('eases from 0 to 1 and clamps outside', () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5);
    expect(ease(-1)).toBe(0);
    expect(ease(2)).toBe(1);
  });

  it('starts every incoming scene hidden or off screen, and ends it fully in place', () => {
    for (const kind of TRANSITION_KINDS) {
      const start = JSON.stringify(enterStyle(kind, 0));
      const end = enterStyle(kind, 1);
      expect(start, kind).toMatch(/100\.00%|opacity":0|circle\(0\.00%|polygon\(0% 0%, 0\.00%/);
      if (end.opacity !== undefined) expect(end.opacity).toBe(1);
      if (typeof end.transform === 'string')
        expect(end.transform).toMatch(/\(0\.00%\)|scale\(1\.0000\)/);
      if (typeof end.clipPath === 'string' && kind === 'wipe')
        expect(end.clipPath).toContain('0.00%');
    }
    expect(enterStyle('diagonal', 1).clipPath).toBe(
      'polygon(0% 0%, 100% 0%, 100% 100.00%, 100.00% 100%, 0% 100%)',
    );
    expect(enterStyle('iris', 1).clipPath).toBe('circle(75.00% at 50% 50%)');
  });

  it('leaves the outgoing scene untouched at the start of the transition', () => {
    for (const kind of TRANSITION_KINDS) {
      const s = exitStyle(kind, 0);
      if (typeof s.transform === 'string')
        expect(s.transform).toMatch(/\(-?0\.00%\)|scale\(1\.0000\)/);
      if (typeof s.filter === 'string') expect(s.filter).toBe('blur(0.00px)');
    }
    expect(exitStyle('push', 1).transform).toBe('translateX(-100.00%)');
  });
});

describe('sound effects', () => {
  it('gives every transition a sound, played under the voice', () => {
    for (const kind of TRANSITION_KINDS) expect(SFX_FILES[TRANSITION_SFX[kind]]).toBeTruthy();
    expect(SFX_VOLUME).toBeGreaterThan(0);
    expect(SFX_VOLUME).toBeLessThan(0.5);
    for (const lead of Object.values(SFX_LEAD_FRAMES)) expect(lead).toBeGreaterThanOrEqual(0);
  });

  it('synthesises short effects that peak at -3 dBFS and end in silence', () => {
    for (const name of Object.keys(SFX_FILES) as SfxName[]) {
      const s = synthSfx(name);
      const seconds = s.length / SFX_SAMPLE_RATE;
      expect(seconds, name).toBeGreaterThan(0.05);
      expect(seconds, name).toBeLessThan(0.8);
      const peak = s.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      expect(peak, name).toBeCloseTo(0.708, 2);
      expect(Math.abs(s[s.length - 1] ?? 1), name).toBeLessThan(0.001);
    }
  });

  it('matches the committed files byte for byte (run `pnpm sfx` after changing the synth)', () => {
    for (const name of Object.keys(SFX_FILES) as SfxName[]) {
      const committed = readFileSync(join(__dirname, '..', SFX_FILES[name]));
      expect(Buffer.from(wavBytes(synthSfx(name))).equals(committed), name).toBe(true);
    }
  });

  it('writes a valid mono 16-bit WAV header', () => {
    const bytes = wavBytes(new Float32Array([0, 0.5, -0.5]));
    const text = (a: number, b: number) => String.fromCharCode(...bytes.slice(a, b));
    expect(text(0, 4)).toBe('RIFF');
    expect(text(8, 12)).toBe('WAVE');
    expect(bytes.length).toBe(44 + 6);
    const v = new DataView(bytes.buffer);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(SFX_SAMPLE_RATE);
    expect(v.getInt16(46, true)).toBe(16384);
  });
});
