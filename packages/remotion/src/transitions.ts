import type { CSSProperties } from 'react';

/**
 * Scene transitions and the sound effect that goes with each one. The next scene starts at its
 * usual frame (so the voice and captions keep their timing) and plays its transition over its
 * first TRANSITION_FRAMES frames, on top of the previous scene, which stays on screen that much
 * longer underneath. Every scene change also plays a short sound effect, under the voice.
 */

export const TRANSITION_KINDS = [
  'push',
  'slide',
  'wipe',
  'zoom',
  'iris',
  'blur',
  'diagonal',
] as const;
export type TransitionKind = (typeof TRANSITION_KINDS)[number];

/** 0.4 s at 30 fps. */
export const TRANSITION_FRAMES = 12;

/** Scene-change sounds, plus the soft tick under key caption words. */
export type SfxName = 'whoosh' | 'swish' | 'pop' | 'tick';

/** The sound effect for each transition: moves whoosh, wipes swish, reveals pop. */
export const TRANSITION_SFX: Record<TransitionKind, SfxName> = {
  push: 'whoosh',
  slide: 'whoosh',
  diagonal: 'whoosh',
  wipe: 'swish',
  blur: 'swish',
  zoom: 'pop',
  iris: 'pop',
};

/** Sound effect files, as served from the bundle's public/ folder. */
export const SFX_FILES: Record<SfxName, string> = {
  whoosh: 'sfx/whoosh.wav',
  swish: 'sfx/swish.wav',
  pop: 'sfx/pop.wav',
  tick: 'sfx/tick.wav',
};

/** Effect loudness (0–1); the voice plays at 1, so the effect sits well under it. */
export const SFX_VOLUME = 0.28;

/** Frames the effect starts before the cut, so its loudest moment lands on the transition. */
export const SFX_LEAD_FRAMES: Record<SfxName, number> = { whoosh: 4, swish: 3, pop: 0, tick: 0 };

/** FNV-1a hash, so the same storyboard always gets the same transitions. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * The transition into each scene (null for the first). Chosen from the scene ids, so a video is
 * rendered the same way every time; stepping through the list 3 at a time (7 kinds, so every
 * kind comes up) means no two scene changes in a row look alike.
 */
export function planTransitions(sceneIds: readonly string[]): (TransitionKind | null)[] {
  const n = TRANSITION_KINDS.length;
  const start = hash(sceneIds.join('|')) % n;
  return sceneIds.map((_, i) =>
    i === 0 ? null : (TRANSITION_KINDS[(start + (i - 1) * 3) % n] as TransitionKind),
  );
}

/** Ease in and out (cubic), so moves start and land softly. */
export function ease(p: number): number {
  const x = Math.min(1, Math.max(0, p));
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

const pct = (n: number) => `${n.toFixed(2)}%`;

/** Style of the incoming scene, `p` from 0 (start of the transition) to 1 (done). */
export function enterStyle(kind: TransitionKind, p: number): CSSProperties {
  const e = ease(p);
  switch (kind) {
    case 'push':
      return { transform: `translateX(${pct((1 - e) * 100)})` };
    case 'slide':
      return { transform: `translateY(${pct((1 - e) * 100)})` };
    case 'wipe':
      return { clipPath: `inset(0 0 0 ${pct((1 - e) * 100)})` };
    case 'zoom':
      return { opacity: e, transform: `scale(${(1.25 - 0.25 * e).toFixed(4)})` };
    case 'iris':
      return { clipPath: `circle(${pct(e * 75)} at 50% 50%)` };
    case 'blur':
      return { opacity: e, filter: `blur(${((1 - e) * 16).toFixed(2)}px)` };
    case 'diagonal': {
      // A slanted edge sweeping from top-left to bottom-right; 0–200 covers the whole frame.
      // The edge runs from (d, 0) down to (0, d), so the revealed area is the corner behind it.
      const d = e * 200;
      return {
        clipPath:
          d <= 100
            ? `polygon(0% 0%, ${pct(d)} 0%, 0% ${pct(d)})`
            : `polygon(0% 0%, 100% 0%, 100% ${pct(d - 100)}, ${pct(d - 100)} 100%, 0% 100%)`,
      };
    }
  }
}

/** Style of the outgoing scene while the next one comes in over it. */
export function exitStyle(kind: TransitionKind, p: number): CSSProperties {
  const e = ease(p);
  switch (kind) {
    case 'push':
      return { transform: `translateX(${pct(-e * 100)})` };
    case 'slide':
      return { transform: `translateY(${pct(-e * 18)})`, opacity: 1 - 0.4 * e };
    case 'zoom':
      return { transform: `scale(${(1 - 0.08 * e).toFixed(4)})` };
    case 'blur':
      return { filter: `blur(${(e * 16).toFixed(2)}px)` };
    default:
      // Wipes and reveals leave the old scene still while the new one is drawn over it.
      return {};
  }
}
