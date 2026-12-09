import type { SceneData } from '../scenes/types';

/** Zeni's expressions. */
export const MOODS = ['happy', 'thinking', 'surprised', 'explaining', 'celebrating'] as const;
export type Mood = (typeof MOODS)[number];

/** Scenes where Zeni appears: the ones built around one big line (title, statement, quote, closing). */
export const MASCOT_SCENE_TYPES: ReadonlySet<string> = new Set([
  'title_card',
  'big_statement',
  'quote',
  'closing_cta',
]);

const SURPRISE = /!|\b(wow|surprising|actually|myth|secret|never|double[sd]?|million|billion)\b/i;

/**
 * How Zeni reacts to a scene: celebrating at the close, thinking on questions, surprised on
 * big facts, happy on the opening title, explaining (pointing at the illustration) otherwise.
 */
export function pickMood(scene: Pick<SceneData, 'visual'>, index: number, total: number): Mood {
  const text = (scene.visual.text ?? []).join(' ');
  if (scene.visual.type === 'closing_cta' || index === total - 1) return 'celebrating';
  if (text.includes('?')) return 'thinking';
  if (SURPRISE.test(text)) return 'surprised';
  if (index === 0 || scene.visual.type === 'title_card') return 'happy';
  return 'explaining';
}

/** Longest a mouth stays open for one word, in frames. */
const WORD_MOUTH_FRAMES = 9;

/**
 * How open the mouth is (0 shut, 1 wide) at `frame`, given the frames where spoken words start
 * (same clock, sorted): one open-and-close per word, shorter when the next word comes sooner.
 */
export function mouthOpen(frame: number, wordFrames: readonly number[]): number {
  let i = -1;
  for (let k = 0; k < wordFrames.length && (wordFrames[k] as number) <= frame; k++) i = k;
  if (i < 0) return 0;
  const start = wordFrames[i] as number;
  const next = wordFrames[i + 1];
  const len = Math.max(
    3,
    Math.min(WORD_MOUTH_FRAMES, next === undefined ? WORD_MOUTH_FRAMES : next - start),
  );
  const t = (frame - start) / len;
  return t >= 1 ? 0 : Math.sin(Math.PI * t);
}

/** True for the few frames of a blink; each scene blinks at its own times. */
export function blinking(frame: number, seed: number): boolean {
  const period = 84 + (seed % 3) * 17;
  const phase = (frame + seed * 23) % period;
  return phase >= period - 4;
}
