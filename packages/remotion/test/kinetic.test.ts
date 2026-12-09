import { describe, expect, it } from 'vitest';
import {
  captionStyle,
  captionTickFrames,
  currentWord,
  TICK_GAP_FRAMES,
  TICK_VOLUME,
  WORD_IN_FRAMES,
  wordMotion,
} from '../src/kinetic';
import { TEMPLATES } from '../src/templates';
import { SFX_VOLUME } from '../src/transitions';

const line = (fromFrame: number, words: [string, number, boolean?][]) => ({
  fromFrame,
  toFrame: fromFrame + 60,
  words: words.map(([text, frame, highlight]) => ({ text, frame, highlight: Boolean(highlight) })),
});

describe('caption styles', () => {
  it('slams hook lines in and uses each template style elsewhere', () => {
    expect(captionStyle('pop', true)).toBe('slam');
    expect(captionStyle('box', false)).toBe('box');
    const styles = new Set(Object.values(TEMPLATES).map((t) => t.caption.style));
    expect(styles).toEqual(new Set(['pop', 'box']));
  });

  it('hides unspoken words and lands every word at full size and opacity', () => {
    for (const style of ['pop', 'box', 'slam'] as const) {
      expect(wordMotion(style, -1).opacity).toBe(0);
      expect(wordMotion(style, 0).opacity).toBeGreaterThan(0);
      const done = wordMotion(style, WORD_IN_FRAMES[style]);
      expect(done).toEqual({ opacity: 1, scale: 1 });
      expect(wordMotion(style, 100)).toEqual({ opacity: 1, scale: 1 });
    }
    expect(wordMotion('pop', 0).scale).toBeLessThan(1);
    expect(wordMotion('slam', 0).scale).toBeGreaterThan(1);
    // Stays inside the caption pill: never more than 1.25x.
    expect(wordMotion('slam', 0).scale).toBeLessThanOrEqual(1.25);
    // Pop overshoots a little on the way in.
    const mid = [1, 2, 3, 4, 5].map((f) => wordMotion('pop', f).scale);
    expect(Math.max(...mid)).toBeGreaterThan(1);
  });

  it('finds the word being spoken', () => {
    const l = line(0, [
      ['How', 0],
      ['do', 5],
      ['plants', 9],
    ]);
    expect(currentWord(l, 0)).toBe(0);
    expect(currentWord(l, 7)).toBe(1);
    expect(currentWord(l, 40)).toBe(2);
    expect(currentWord(line(10, [['Hi', 10]]), 5)).toBe(-1);
  });
});

describe('caption ticks', () => {
  it('ticks on line starts and emphasis words only, spaced out and clear of scene changes', () => {
    const lines = [
      line(0, [
        ['How', 0],
        ['do', 5],
        ['plants', 8, true],
      ]),
      line(30, [
        ['make', 30],
        ['food', 40, true],
      ]),
      line(95, [['Next', 95]]), // right at a scene change
      line(130, [['scene', 130]]),
    ];
    const ticks = captionTickFrames(lines, [0, 98, 200]);
    expect(ticks).toEqual([0, 30, 40, 130]);
    for (let i = 1; i < ticks.length; i++) {
      expect((ticks[i] ?? 0) - (ticks[i - 1] ?? 0)).toBeGreaterThanOrEqual(TICK_GAP_FRAMES);
    }
    expect(captionTickFrames([], [0])).toEqual([]);
  });

  it('keeps ticks quieter than the scene-change sounds', () => {
    expect(TICK_VOLUME).toBeLessThan(SFX_VOLUME);
  });
});
