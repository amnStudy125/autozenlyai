import { describe, expect, it } from 'vitest';
import { alignWords, evenSpacing, similarity } from '../src/align';

const w = (text: string, startMs: number, endMs: number) => ({ text, startMs, endMs });

describe('alignWords', () => {
  it('keeps the script spelling and takes transcript timing', () => {
    const out = alignWords('Hello, World!', [w('hello', 0, 400), w('world', 500, 900)], 1000);
    expect(out).toEqual([w('Hello,', 0, 400), w('World!', 500, 900)]);
  });

  it('interpolates words the transcriber skipped', () => {
    const out = alignWords('one two three four', [w('one', 0, 200), w('four', 800, 1000)], 1000);
    expect(out.map((x) => x.text)).toEqual(['one', 'two', 'three', 'four']);
    expect(out[1]).toEqual(w('two', 200, 500));
    expect(out[2]).toEqual(w('three', 500, 800));
  });

  it('matches near-misses like split or respelled words', () => {
    const out = alignWords('colour theory', [w('color', 100, 400), w('theory', 450, 900)], 1000);
    expect(out[0]?.startMs).toBe(100);
    expect(out[1]?.startMs).toBe(450);
  });

  it('falls back to even spacing with no transcript', () => {
    expect(alignWords('a b', [], 1000)).toEqual(evenSpacing(['a', 'b'], 1000));
  });

  it('scores similarity between 0 and 1', () => {
    expect(similarity('blue', 'blue')).toBe(1);
    expect(similarity('blue', 'xyz')).toBeLessThan(0.3);
  });
});
