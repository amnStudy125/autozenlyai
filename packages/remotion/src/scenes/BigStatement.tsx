import { useCurrentFrame } from 'remotion';
import { enter } from '../motion';
import { SAFE } from '../templates';
import { SceneFrame } from './SceneFrame';
import { fitSize } from './Text';
import type { SceneProps } from './types';

export function BigStatement({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const lines = (scene.visual.text ?? []).slice(0, 2);
  const size = fitSize(lines, 104, 1080 - SAFE.side * 2, t.displayCharWidth);
  return (
    <SceneFrame bottom={700} align="center" style={{ textAlign: 'center' }}>
      {lines.map((line, i) => (
        <div
          key={line}
          style={{
            fontFamily: t.fontDisplay,
            fontWeight: t.displayWeight,
            fontSize: size,
            lineHeight: 1.1,
            letterSpacing: '-0.015em',
            color: i === lines.length - 1 && lines.length > 1 ? t.accent : t.fg,
            ...enter(frame, i * 6),
          }}
        >
          {line}
        </div>
      ))}
    </SceneFrame>
  );
}
