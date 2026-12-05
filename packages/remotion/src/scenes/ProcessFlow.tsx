import { interpolate, useCurrentFrame } from 'remotion';
import { Icon } from '../icons';
import { enter } from '../motion';
import { keyed, revealAt } from './reveal';
import { SceneFrame } from './SceneFrame';
import { clampLines } from './Text';
import type { SceneProps } from './types';

/** Cards stacked top to bottom, joined by arrows that draw in before each next stage. */
export function ProcessFlow({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const items = (scene.visual.items ?? []).slice(0, 4);
  return (
    <SceneFrame>
      {keyed(items, 'flow').map(({ item, i, key }) => {
        const at = revealAt(scene, i);
        const arrow = interpolate(frame, [at - 6, at], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });
        return (
          <div key={key} style={{ display: 'flex', flexDirection: 'column' }}>
            {i > 0 ? (
              <div
                style={{
                  height: 76,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  opacity: arrow,
                  transform: `translateY(${(1 - arrow) * -12}px)`,
                }}
              >
                <Icon name="arrow-down" size={60} color={t.accent} />
              </div>
            ) : null}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 32,
                padding: '34px 40px',
                background: t.card,
                border: `3px ${t.borderStyle} ${i === items.length - 1 ? t.accent : t.cardBorder}`,
                borderRadius: t.radius,
                ...enter(frame, at),
              }}
            >
              <div
                style={{
                  flex: '0 0 auto',
                  width: 88,
                  height: 88,
                  borderRadius: 24,
                  background: t.accent,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name={item.icon} size={52} color={t.onAccent} />
              </div>
              <div
                style={{
                  fontFamily: t.fontBody,
                  fontWeight: 700,
                  fontSize: 52,
                  lineHeight: 1.15,
                  color: t.fg,
                  ...clampLines(2),
                }}
              >
                {item.label}
              </div>
            </div>
          </div>
        );
      })}
    </SceneFrame>
  );
}
