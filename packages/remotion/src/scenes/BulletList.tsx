import { useCurrentFrame } from 'remotion';
import { enter } from '../motion';
import { keyed, revealAt } from './reveal';
import { SceneFrame } from './SceneFrame';
import { clampLines } from './Text';
import type { SceneProps } from './types';

export function BulletList({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const items = (scene.visual.items ?? []).slice(0, 5);
  return (
    <SceneFrame style={{ gap: 28 }}>
      {keyed(items, 'item').map(({ item, i, key }) => (
        <div
          key={key}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 32,
            padding: '32px 40px',
            background: t.card,
            border: `3px ${t.borderStyle} ${t.cardBorder}`,
            borderRadius: t.radius,
            ...enter(frame, revealAt(scene, i)),
          }}
        >
          <div
            style={{
              flex: '0 0 auto',
              width: 72,
              height: 72,
              borderRadius: 36,
              background: t.accent,
              color: t.onAccent,
              fontFamily: t.fontNumeric,
              fontWeight: 800,
              fontSize: Math.round(40 * t.numericScale),
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {i + 1}
          </div>
          <div
            style={{
              fontFamily: t.fontBody,
              fontWeight: 700,
              fontSize: 54,
              lineHeight: 1.15,
              color: t.fg,
              ...clampLines(2),
            }}
          >
            {item.label}
          </div>
        </div>
      ))}
    </SceneFrame>
  );
}
