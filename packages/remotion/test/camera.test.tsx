import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// Render frame 6 of a scene outside a composition.
vi.mock('remotion', async (orig) => ({
  ...(await orig<typeof import('remotion')>()),
  useCurrentFrame: () => 6,
}));

import { ACCENT_SPOTS, BACKDROP_LAYOUTS, backdropLayout } from '../src/Backdrop';
import {
  backgroundTransform,
  beatFrames,
  cameraAt,
  MAX_BEAT_GAP,
  MAX_SHOT_FRAMES,
  MIN_BEAT_GAP,
  MIN_SHOT_FRAMES,
  shotPlan,
  WIDE_LAYOUTS,
} from '../src/camera';
import { HILLS, SKIES } from '../src/cartoon/Cartoon';
import { PAPERS } from '../src/documentary/Doc';

const words = (from: number, to: number, every: number) => {
  const out: number[] = [];
  for (let f = from; f < to; f += every) out.push(f);
  return out;
};

describe('anti-slideshow camera', () => {
  it('cuts long scenes into shots of at most ~3.5 s that cover the whole scene', () => {
    for (const d of [40, 90, 106, 180, 240, 400]) {
      const shots = shotPlan(d, words(0, d, 11), 2);
      expect(shots[0]?.from).toBe(0);
      expect(shots.at(-1)?.to).toBe(d);
      for (const [i, s] of shots.entries()) {
        expect(s.to - s.from).toBeLessThanOrEqual(MAX_SHOT_FRAMES);
        if (shots.length > 1) expect(s.to - s.from).toBeGreaterThanOrEqual(MIN_SHOT_FRAMES);
        if (i > 0) expect(s.from).toBe(shots[i - 1]?.to);
      }
    }
    expect(shotPlan(240, [], 0)).toHaveLength(3);
  });

  it('lands cuts on a spoken word when one is close, and changes the framing at each cut', () => {
    const shots = shotPlan(200, [5, 97, 150], 0);
    expect(shots[1]?.from).toBe(97);
    expect(shots[0]?.framing).not.toEqual(shots[1]?.framing);
    // Consecutive scenes start on different framings.
    expect(shotPlan(80, [], 0)[0]?.framing).not.toEqual(shotPlan(80, [], 1)[0]?.framing);
  });

  it('has a beat every 1.2 to 1.8 s, on words where it can, even in silence', () => {
    for (const w of [words(0, 300, 7), [], [20, 200]]) {
      const b = beatFrames(300, w);
      expect(b.length).toBeGreaterThan(3);
      for (let i = 1; i < b.length; i++) {
        const gap = (b[i] as number) - (b[i - 1] as number);
        expect(gap).toBeLessThanOrEqual(MAX_BEAT_GAP);
        expect(gap).toBeGreaterThanOrEqual(Math.min(MIN_BEAT_GAP, MAX_BEAT_GAP / 2));
      }
    }
    expect(beatFrames(300, [20, 70, 140])).toEqual(expect.arrayContaining([20, 70, 140]));
  });

  it('keeps the camera gentle and the background overscanned (no NaN, no edges showing)', () => {
    const shots = shotPlan(240, words(0, 240, 9), 3);
    const beats = beatFrames(240, words(0, 240, 9));
    for (let f = 0; f < 240; f++) {
      const c = cameraAt(f, shots, beats);
      expect(c.scale).toBeGreaterThanOrEqual(1);
      expect(c.scale).toBeLessThanOrEqual(1.11);
      expect(Math.abs(c.x)).toBeLessThanOrEqual(32);
      const bg = backgroundTransform(f, shots, beats);
      expect(bg).not.toContain('NaN');
      const s = Number(bg.match(/scale\(([\d.]+)\)/)?.[1]);
      const tx = Math.abs(Number(bg.match(/translate\((-?[\d.]+)px/)?.[1]));
      // Overscan on each side must cover the sideways shift.
      expect(((s - 1) * 1080) / 2).toBeGreaterThan(tx);
    }
  });

  it('gives neighbouring scenes a different background in every style', () => {
    expect(backdropLayout(0)).not.toBe(backdropLayout(1));
    expect(BACKDROP_LAYOUTS.length).toBeGreaterThanOrEqual(4);
    expect(SKIES.length).toBeGreaterThanOrEqual(5);
    expect(HILLS.length).toBeGreaterThanOrEqual(3);
    expect(PAPERS[0]).not.toBe(PAPERS[1]);
  });

  it('puts beat accents in the side margins, clear of the Reels buttons', () => {
    for (const s of ACCENT_SPOTS) {
      expect(s.x < 120 || s.x > 960).toBe(true);
      if (s.x > 900) expect(s.y).toBeLessThan(1000);
      expect(s.y).toBeLessThan(1920 - 384 - 200);
    }
  });

  it('renders backdrops and accents without NaN', async () => {
    const { Backdrop, BeatAccents } = await import('../src/Backdrop');
    const { getTemplate } = await import('../src/templates');
    const html = renderToStaticMarkup(
      <>
        <Backdrop index={2} t={getTemplate('bold-dark')} beats={[0]} />
        <BeatAccents index={1} t={getTemplate('clean-light')} beats={[0]} />
      </>,
    );
    expect(html).not.toContain('NaN');
  });

  it('keeps wide card layouts inside the 80 px side margins and out of the Reels column', () => {
    expect(WIDE_LAYOUTS.has('comparison')).toBe(true);
    expect(WIDE_LAYOUTS.has('numbered_steps')).toBe(true);
    expect(WIDE_LAYOUTS.has('bullet_list')).toBe(true);
    expect(WIDE_LAYOUTS.has('big_statement')).toBe(false);
    for (const variant of [0, 1, 2, 3]) {
      const w = words(0, 300, 8);
      const shots = shotPlan(300, w, variant);
      const beats = beatFrames(300, w);
      for (let f = 0; f < 300; f++) {
        const c = cameraAt(f, shots, beats, true);
        // A card from 80 px to 1000 px, scaled about the centre and shifted by x.
        const left = 540 - 460 * c.scale + c.x;
        const right = 540 + 460 * c.scale + c.x;
        expect(left).toBeGreaterThanOrEqual(80 - 1e-9);
        expect(right).toBeLessThanOrEqual(1000 + 1e-9);
        expect(c.scale).toBeLessThanOrEqual(1);
      }
    }
  });
});
