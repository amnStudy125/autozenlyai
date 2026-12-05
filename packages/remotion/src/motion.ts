import { Easing, interpolate } from 'remotion';

const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);

/** Enter animation: fade + 24 px rise over ~300 ms (9 frames at 30 fps). */
export function enter(frame: number, start = 0, duration = 9) {
  const t = interpolate(frame, [start, start + duration], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_OUT,
  });
  return { opacity: t, transform: `translateY(${(1 - t) * 24}px)` };
}

/** Exit: fade out over the last 9 frames of the scene. */
export function exitOpacity(frame: number, durationFrames: number, duration = 9) {
  return interpolate(frame, [durationFrames - duration, durationFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
}

/** Slow 3% zoom across the scene so static frames never feel frozen. */
export function drift(frame: number, durationFrames: number) {
  const s = interpolate(frame, [0, durationFrames], [1, 1.03], { extrapolateRight: 'clamp' });
  return `scale(${s})`;
}

/**
 * Ken Burns move for a background picture: a slow zoom from 108% to 118% plus a small pan.
 * `variant` (from the scene index) alternates the pan direction so cuts don't feel repetitive.
 */
export function kenBurns(frame: number, durationFrames: number, variant: number) {
  const t = interpolate(frame, [0, durationFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const scale = 1.08 + 0.1 * t;
  const dir = variant % 2 === 0 ? 1 : -1;
  const x = dir * (-24 + 48 * t);
  const y = (variant % 3) - 1 === 0 ? 0 : ((variant % 3) - 1) * (-16 + 32 * t);
  return `scale(${scale.toFixed(4)}) translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
}
