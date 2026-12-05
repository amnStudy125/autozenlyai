import { useCurrentFrame } from 'remotion';
import { enter } from '../motion';
import { SAFE } from '../templates';
import { SceneFrame } from './SceneFrame';
import { fitSize } from './Text';
import type { SceneProps } from './types';

/** A quotation in large type under an oversized quote mark; a second line is the attribution. */
export function Quote({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const [quote = '', source] = scene.visual.text ?? [];
  const size = fitSize([quote], 92, 1080 - SAFE.side * 2, t.displayCharWidth);
  const by = source?.trim().replace(/^[-–—\s]+/, '');
  return (
    <SceneFrame bottom={700}>
      <div
        style={{
          fontFamily: t.fontDisplay,
          fontWeight: 700,
          fontSize: 280,
          lineHeight: 0.8,
          height: 150,
          color: t.accent,
          ...enter(frame, 0, 8),
        }}
      >
        “
      </div>
      <div
        style={{
          fontFamily: t.fontDisplay,
          fontWeight: t.displayWeight,
          fontSize: size,
          lineHeight: 1.15,
          letterSpacing: '-0.01em',
          color: t.fg,
          ...enter(frame, 4),
        }}
      >
        {quote}
      </div>
      {by ? (
        <div
          style={{
            marginTop: 40,
            display: 'flex',
            alignItems: 'center',
            gap: 20,
            fontFamily: t.fontBody,
            fontWeight: 700,
            fontSize: 44,
            color: t.muted,
            ...enter(frame, 14),
          }}
        >
          <div style={{ width: 56, height: 6, borderRadius: 3, background: t.accent }} />
          {by}
        </div>
      ) : null}
    </SceneFrame>
  );
}
