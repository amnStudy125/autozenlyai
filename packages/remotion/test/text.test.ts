import { describe, expect, it } from 'vitest';
import { fitSize, MIN_HEADLINE } from '../src/scenes/Text';

const W = 920;

describe('fitSize', () => {
  it('keeps short lines large', () => {
    expect(fitSize(['Why is the sky blue?'], 120, W, 0.6)).toBe(120);
    expect(fitSize(['Sunlight holds', 'every color'], 104, W)).toBe(104);
  });

  it('wraps long two-line text instead of shrinking it below the minimum', () => {
    const lines = ['Your morning coffee has more caffeine', 'than a can of energy drink'];
    expect(fitSize(lines, 104, W)).toBeGreaterThanOrEqual(MIN_HEADLINE);
    const max = ['x'.repeat(60), 'y'.repeat(60)];
    expect(fitSize(max, 110, W, 0.6)).toBe(MIN_HEADLINE);
    expect(fitSize(['z'.repeat(60)], 120, W, 0.6)).toBe(MIN_HEADLINE);
  });

  it('is never smaller than the captions (60 px)', () => {
    for (let n = 1; n <= 60; n++) {
      expect(fitSize(['a'.repeat(n), 'b'.repeat(n)], 104, W)).toBeGreaterThan(60);
    }
  });

  it('sets a narrow display font (chalk script) larger so it reads the same size', () => {
    expect(fitSize(['Why is the sky blue?'], 120, W, 0.42)).toBe(160);
    expect(fitSize(['x'.repeat(60)], 120, W, 0.42)).toBe(Math.round(MIN_HEADLINE * (0.56 / 0.42)));
  });
});
