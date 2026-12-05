import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Icon } from '../icons';
import { Heading } from './Heading';
import { keyed, revealAt } from './reveal';
import { SceneFrame } from './SceneFrame';
import { clampLines } from './Text';
import type { SceneProps } from './types';

/** Up to six tiles in two columns; each icon pops in as its word is spoken. */
export function IconGrid({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items = (scene.visual.items ?? []).slice(0, 6);
  const compact = items.length > 4;
  return (
    <SceneFrame>
      <Heading text={scene.visual.text?.[0]} t={t} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28 }}>
        {keyed(items, 'tile').map(({ item, i, key }) => {
          const pop = spring({
            frame: frame - revealAt(scene, i),
            fps,
            config: { damping: 13, mass: 0.7 },
          });
          return (
            <div
              key={key}
              style={{
                width: 'calc(50% - 14px)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                gap: compact ? 16 : 24,
                padding: compact ? '28px 16px' : '40px 20px',
                background: t.card,
                border: `3px ${t.borderStyle} ${t.cardBorder}`,
                borderRadius: t.radius,
                opacity: Math.min(1, pop * 1.5),
                transform: `scale(${0.85 + 0.15 * pop})`,
              }}
            >
              <div
                style={{
                  width: compact ? 104 : 136,
                  height: compact ? 104 : 136,
                  borderRadius: '50%',
                  background: t.accent,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name={item.icon} size={compact ? 58 : 76} color={t.onAccent} />
              </div>
              <div
                style={{
                  fontFamily: t.fontBody,
                  fontWeight: 700,
                  fontSize: compact ? 40 : 46,
                  lineHeight: 1.15,
                  color: t.fg,
                  ...clampLines(2),
                }}
              >
                {item.label}
              </div>
            </div>
          );
        })}
      </div>
    </SceneFrame>
  );
}
