import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { enter } from '../motion';
import { SAFE } from '../templates';
import { SceneFrame } from './SceneFrame';
import { fitSize } from './Text';
import type { SceneProps } from './types';

export function ClosingCta({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lines = (scene.visual.text ?? []).slice(0, 2);
  const size = fitSize(lines, 110, 1080 - SAFE.side * 2, t.displayCharWidth);
  const pop = spring({ frame: frame - 12, fps, config: { damping: 14 } });
  return (
    <SceneFrame bottom={700} align="center" style={{ textAlign: 'center' }}>
      {lines.map((line, i) => (
        <div
          key={line}
          style={{
            fontFamily: t.fontDisplay,
            fontWeight: t.displayWeight,
            fontSize: size,
            lineHeight: 1.08,
            color: t.fg,
            ...enter(frame, i * 6),
          }}
        >
          {line}
        </div>
      ))}
      <div
        style={{
          marginTop: 64,
          padding: '28px 56px',
          borderRadius: 999,
          background: t.accent,
          color: t.onAccent,
          fontFamily: t.fontBody,
          fontWeight: 800,
          fontSize: 48,
          opacity: interpolate(pop, [0, 1], [0, 1]),
          transform: `scale(${interpolate(pop, [0, 1], [0.9, 1])})`,
        }}
      >
        Follow for more
      </div>
    </SceneFrame>
  );
}
