import type { RenderInput } from '@autozenly/core';
import { useCurrentFrame } from 'remotion';
import { captionStyle, currentWord, wordMotion } from './kinetic';
import { SAFE, type Template } from './templates';

type Line = RenderInput['captions'][number];

/**
 * One caption line at a time, inside the safe zone. Words appear as they are spoken, each with
 * the template's animation (hook lines slam in), and the spoken word is highlighted.
 */
/** Distance from the frame's bottom to the caption block's bottom edge. */
export const CAPTION_BOTTOM = SAFE.bottom + 24;
/**
 * The tallest a caption block gets: two lines at the biggest (hook) size of any template, plus
 * the pill's padding. Things placed above the captions keep clear of this.
 */
export const CAPTION_MAX_HEIGHT = Math.ceil(2 * 62 * 1.15 * 1.2 + 36);

/**
 * The backing behind a caption chunk, so every word reads over any picture: a pill for the pop
 * styles, and for the box style a dark rounded band behind the whole chunk (not only behind the
 * spoken word), plus a dark outline on the letters.
 */
export function captionBacking(
  t: Template,
  pill: boolean,
): {
  background: string;
  padding: string;
  borderRadius: number;
  boxShadow: string;
  textShadow?: string;
} {
  if (pill) {
    return {
      background: t.caption.bg,
      padding: '18px 40px',
      borderRadius: 999,
      boxShadow: t.caption.shadow,
    };
  }
  return {
    background: t.caption.bg,
    padding: '10px 26px',
    borderRadius: 28,
    boxShadow: t.caption.shadow,
    textShadow: '0 2px 6px rgba(0,0,0,0.6), 0 0 2px rgba(0,0,0,0.9)',
  };
}

export function Captions({ lines, t, hookEnd }: { lines: Line[]; t: Template; hookEnd: number }) {
  const frame = useCurrentFrame();
  const line = lines.find((l) => frame >= l.fromFrame && frame < l.toFrame);
  if (!line) return null;
  const style = captionStyle(t.caption.style, line.fromFrame < hookEnd);
  const current = currentWord(line, frame);
  const keyed = line.words.map((w, i) => ({ w, i, key: `${line.fromFrame}-${i}` }));
  const chars = line.words.reduce((n, w) => n + w.text.length + 1, 0);
  // Shrink long override lines before they would wrap; never below 44 px. Hook lines are bigger.
  const base = style === 'slam' ? Math.round(t.caption.size * 1.15) : t.caption.size;
  const size = Math.max(44, Math.min(base, Math.floor(1700 / Math.max(chars, 1))));
  const pill = style !== 'box';
  const backing = captionBacking(t, pill);
  return (
    <div
      style={{
        position: 'absolute',
        left: SAFE.side,
        right: SAFE.side,
        bottom: CAPTION_BOTTOM,
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          ...backing,
          color: t.caption.fg,
          fontFamily: t.fontBody,
          fontWeight: 800,
          fontSize: size,
          lineHeight: 1.2,
          textTransform: t.caption.uppercase ? 'uppercase' : 'none',
          textAlign: 'center',
        }}
      >
        {keyed.map(({ w, i, key }) => {
          const { opacity, scale } = wordMotion(style, frame - w.frame);
          const spoken = i === current;
          const boxed = style === 'box' && spoken;
          return (
            <span key={key}>
              {i > 0 ? ' ' : ''}
              <span
                style={{
                  display: 'inline-block',
                  opacity,
                  transform: `scale(${scale.toFixed(4)})`,
                  transformOrigin: '50% 70%',
                  color: boxed
                    ? t.caption.onHighlight
                    : spoken || w.highlight
                      ? t.caption.highlight
                      : undefined,
                  background: boxed ? t.caption.highlight : undefined,
                  borderRadius: boxed ? 14 : undefined,
                  padding: boxed ? '0 10px' : undefined,
                  margin: boxed ? '0 -4px' : undefined,
                  textShadow: boxed ? 'none' : undefined,
                }}
              >
                {w.text}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
