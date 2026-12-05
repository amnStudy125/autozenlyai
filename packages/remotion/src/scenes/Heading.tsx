import { useCurrentFrame } from 'remotion';
import { enter } from '../motion';
import type { Template } from '../templates';
import { clampLines, displayScale } from './Text';

/** Optional small heading above a layout (the scene's first text line). */
export function Heading({ text, t }: { text?: string; t: Template }) {
  const frame = useCurrentFrame();
  if (!text?.trim()) return null;
  return (
    <div
      style={{
        fontFamily: t.fontDisplay,
        fontWeight: t.displayWeight,
        fontSize: Math.round(64 * displayScale(t.displayCharWidth)),
        lineHeight: 1.1,
        letterSpacing: '-0.015em',
        color: t.fg,
        marginBottom: 40,
        ...clampLines(2),
        ...enter(frame, 0),
      }}
    >
      {text}
    </div>
  );
}
