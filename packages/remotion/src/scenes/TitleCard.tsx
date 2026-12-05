import { useCurrentFrame } from 'remotion';
import { enter } from '../motion';
import { SAFE } from '../templates';
import { SceneFrame } from './SceneFrame';
import { fitSize } from './Text';
import type { SceneProps } from './types';

export function TitleCard({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const lines = (scene.visual.text ?? []).slice(0, 2);
  const size = fitSize(lines, 120, 1080 - SAFE.side * 2, t.displayCharWidth);
  return (
    <SceneFrame bottom={700}>
      <div
        style={{
          width: 120,
          height: 12,
          borderRadius: 6,
          background: t.accent,
          marginBottom: 48,
          ...enter(frame, 0, 8),
        }}
      />
      {lines.map((line, i) => (
        <div
          key={line}
          style={{
            fontFamily: t.fontDisplay,
            fontWeight: t.displayWeight,
            fontSize: size,
            lineHeight: 1.05,
            letterSpacing: '-0.02em',
            color: i === 0 ? t.fg : t.accent,
            ...enter(frame, 3 + i * 5),
          }}
        >
          {line}
        </div>
      ))}
    </SceneFrame>
  );
}
