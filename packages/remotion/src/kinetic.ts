import type { RenderInput } from '@autozenly/core';

/**
 * Kinetic captions: each word appears when it is spoken, with a small animation, and a soft
 * tick plays on key words. Pure maths here; Captions.tsx and Explainer.tsx draw and play it.
 */

type Line = RenderInput['captions'][number];

export type CaptionStyle = 'pop' | 'box' | 'slam';

/** Hook lines slam in; every other line uses the template's style. */
export function captionStyle(templateStyle: 'pop' | 'box', isHook: boolean): CaptionStyle {
  return isHook ? 'slam' : templateStyle;
}

/** Frames a word takes to land. */
export const WORD_IN_FRAMES: Record<CaptionStyle, number> = { pop: 6, box: 5, slam: 5 };

/** Back-out easing: overshoots a little past 1, then settles, so words "pop". */
function backOut(p: number): number {
  const c = 1.9;
  const x = p - 1;
  return 1 + (c + 1) * x ** 3 + c * x ** 2;
}

/**
 * A word's look `since` frames after it is spoken (negative = not yet spoken). Unspoken words
 * are invisible but keep their space, so the line never reflows as words arrive.
 */
/** How much bigger a slammed hook word starts than its resting size. */
export const SLAM_EXTRA = 0.25;

export function wordMotion(style: CaptionStyle, since: number): { opacity: number; scale: number } {
  if (since < 0) return { opacity: 0, scale: 1 };
  const p = Math.min(1, since / WORD_IN_FRAMES[style]);
  const opacity = Math.min(1, since / 2 + 0.25);
  if (style === 'slam') {
    // Lands from big to normal size, fast at first. Starting at 1.25x keeps the word inside
    // the caption pill (bigger starts spilled past its edge for a few frames).
    return { opacity, scale: 1 + SLAM_EXTRA * (1 - p) ** 3 };
  }
  const from = style === 'box' ? 0.75 : 0.55;
  return { opacity, scale: from + (1 - from) * backOut(p) };
}

/** Index of the word being spoken at `frame` (the last one that has started), or -1. */
export function currentWord(line: Line, frame: number): number {
  let idx = -1;
  line.words.forEach((w, i) => {
    if (frame >= w.frame) idx = i;
  });
  return idx;
}

/** A tick never plays this close to the one before it, or to a scene change's whoosh. */
export const TICK_GAP_FRAMES = 10;
export const TICK_CLEAR_OF_TRANSITION = 8;

/**
 * Frames that get the soft caption tick: the first word of each line and each highlighted
 * (emphasis) word, but not every word, and never on top of a scene change's sound.
 */
export function captionTickFrames(lines: Line[], sceneStarts: number[]): number[] {
  const changes = sceneStarts.slice(1);
  const candidates = lines
    .flatMap((l) => l.words.filter((w, i) => i === 0 || w.highlight).map((w) => w.frame))
    .sort((a, b) => a - b);
  const out: number[] = [];
  for (const f of candidates) {
    const last = out.at(-1);
    if (last !== undefined && f - last < TICK_GAP_FRAMES) continue;
    if (changes.some((c) => Math.abs(f - c) < TICK_CLEAR_OF_TRANSITION)) continue;
    out.push(f);
  }
  return out;
}

/** Caption tick loudness: quieter than the scene-change sounds, well under the voice. */
export const TICK_VOLUME = 0.16;
