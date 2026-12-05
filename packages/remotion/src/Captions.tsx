import type { RenderInput } from '@autozenly/core';
import { useCurrentFrame } from 'remotion';
import { SAFE, type Template } from './templates';

type Line = RenderInput['captions'][number];

/** One caption line at a time, inside the safe zone, current word highlighted. */
export function Captions({ lines, t }: { lines: Line[]; t: Template }) {
  const frame = useCurrentFrame();
  const line = lines.find((l) => frame >= l.fromFrame && frame < l.toFrame);
  if (!line) return null;
  const current = line.words.reduce((idx, w, i) => (frame >= w.frame ? i : idx), 0);
  const keyed = line.words.map((w, i) => ({ w, i, key: `${line.fromFrame}-${i}` }));
  const chars = line.words.reduce((n, w) => n + w.text.length + 1, 0);
  // Shrink long override lines before they would wrap; never below 44 px.
  const size = Math.max(44, Math.min(t.caption.size, Math.floor(1700 / Math.max(chars, 1))));
  return (
    <div
      style={{
        position: 'absolute',
        left: SAFE.side,
        right: SAFE.side,
        bottom: SAFE.bottom + 24,
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          background: t.caption.bg,
          color: t.caption.fg,
          borderRadius: 999,
          padding: '18px 40px',
          fontFamily: t.fontBody,
          fontWeight: 800,
          fontSize: size,
          lineHeight: 1.2,
          textTransform: t.caption.uppercase ? 'uppercase' : 'none',
          boxShadow: t.caption.shadow,
          textAlign: 'center',
        }}
      >
        {keyed.map(({ w, i, key }) => (
          <span
            key={key}
            style={{ color: i === current || w.highlight ? t.caption.highlight : undefined }}
          >
            {i > 0 ? ' ' : ''}
            {w.text}
          </span>
        ))}
      </div>
    </div>
  );
}
