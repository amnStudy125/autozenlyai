import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CAPTION_BOTTOM, CAPTION_MAX_HEIGHT } from '../src/Captions';
import { drawMascot, MASCOT_CORNER } from '../src/mascot/Mascot';
import { blinking, MASCOT_SCENE_TYPES, MOODS, mouthOpen, pickMood } from '../src/mascot/mood';

const scene = (type: string, text: string[] = []) => ({ visual: { type, text } as never });

describe('mascot (Zeni)', () => {
  it('draws every expression, open or shut, at any frame, without NaN', () => {
    expect(MOODS).toEqual(['happy', 'thinking', 'surprised', 'explaining', 'celebrating']);
    for (const m of MOODS) {
      for (const f of [0, 7, 45, 400]) {
        for (const [open, blink] of [
          [0, false],
          [1, false],
          [0.5, true],
        ] as const) {
          const svg = renderToStaticMarkup(
            <svg aria-hidden="true">{drawMascot(m, f, open, blink)}</svg>,
          );
          expect(svg, `${m} f=${f}`).toMatch(/<(path|ellipse|circle)/);
          expect(svg, `${m} f=${f}`).not.toContain('NaN');
        }
      }
    }
  });

  it('reacts to the scene: celebrates at the close, thinks on questions, is surprised by big facts', () => {
    expect(pickMood(scene('title_card', ['Compound interest']), 0, 6)).toBe('happy');
    expect(pickMood(scene('big_statement', ['Why is the sky blue?']), 2, 6)).toBe('thinking');
    expect(pickMood(scene('big_statement', ['Your money doubles']), 2, 6)).toBe('surprised');
    expect(pickMood(scene('big_statement', ['Start early', 'and stay steady']), 3, 6)).toBe(
      'explaining',
    );
    expect(pickMood(scene('closing_cta', ['Follow for more']), 5, 6)).toBe('celebrating');
    expect(pickMood(scene('quote', ['A quote']), 5, 6)).toBe('celebrating'); // last scene
  });

  it('only appears on title, statement, quote and closing scenes', () => {
    expect([...MASCOT_SCENE_TYPES].sort()).toEqual(
      ['big_statement', 'closing_cta', 'quote', 'title_card'].sort(),
    );
  });

  it('opens and closes its mouth once per spoken word, and stays shut in silence', () => {
    const words = [10, 14, 40];
    expect(mouthOpen(5, words)).toBe(0); // before the first word
    expect(mouthOpen(10, words)).toBe(0); // each word starts shut...
    expect(mouthOpen(12, words)).toBeGreaterThan(0.9); // ...opens mid-word
    expect(mouthOpen(14, words)).toBe(0); // the next word comes after 4 frames
    expect(mouthOpen(30, words)).toBe(0); // a pause between words
    expect(mouthOpen(44, words)).toBeGreaterThan(0.5);
    expect(mouthOpen(60, words)).toBe(0); // after the last word
  });

  it('blinks briefly, at different times in different scenes', () => {
    const shut = (seed: number) =>
      Array.from({ length: 300 }, (_, f) => blinking(f, seed)).filter(Boolean).length;
    expect(shut(0)).toBeGreaterThan(0);
    expect(shut(0)).toBeLessThan(20);
    const first = (seed: number) =>
      Array.from({ length: 300 }, (_, f) => f).find((f) => blinking(f, seed));
    expect(first(0)).not.toBe(first(1));
  });

  it('stands bottom-left in corner mode, clear of the Reels buttons and of two-line captions', () => {
    expect(MASCOT_CORNER.left).toBeLessThan(100);
    expect('right' in MASCOT_CORNER).toBe(false);
    // At least 40 px above the top of the tallest caption block.
    expect(MASCOT_CORNER.bottom).toBeGreaterThanOrEqual(CAPTION_BOTTOM + CAPTION_MAX_HEIGHT + 40);
    expect(CAPTION_MAX_HEIGHT).toBeGreaterThanOrEqual(2 * 60 * 1.2);
  });
});
