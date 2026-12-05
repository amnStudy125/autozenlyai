import type { SceneData } from './types';

/**
 * Frame (relative to the scene) at which item `i` appears: its cue word when the narration has
 * one, otherwise a short stagger. Cue frames in the render input are absolute.
 */
export function revealAt(scene: SceneData, i: number, stagger = 6): number {
  const cue = scene.cues.find((c) => c.itemIndex === i)?.frame;
  return (cue ?? scene.fromFrame + stagger * (i + 1)) - scene.fromFrame;
}

/**
 * Pairs each item with its position and a React key. Scene lists are fixed for the whole scene
 * (never reordered), so a position-based key is stable.
 */
export function keyed<T>(items: T[], prefix: string): { item: T; i: number; key: string }[] {
  return items.map((item, i) => ({ item, i, key: `${prefix}-${i}` }));
}
