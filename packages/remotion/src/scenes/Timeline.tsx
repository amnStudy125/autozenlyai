import { interpolate, useCurrentFrame } from 'remotion';
import { enter } from '../motion';
import { Heading } from './Heading';
import { keyed, revealAt } from './reveal';
import { SceneFrame } from './SceneFrame';
import { clampLines } from './Text';
import type { SceneProps } from './types';

/** A vertical line that grows downward; each event's dot and label land as it is spoken. */
export function Timeline({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const items = (scene.visual.items ?? []).slice(0, 5);
  const first = revealAt(scene, 0);
  const last = revealAt(scene, items.length - 1);
  const grow = interpolate(frame, [first, Math.max(first + 1, last + 6)], [0.08, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <SceneFrame>
      <Heading text={scene.visual.text?.[0]} t={t} />
      <div style={{ position: 'relative', paddingLeft: 84 }}>
        <div
          style={{
            position: 'absolute',
            left: 22,
            top: 20,
            bottom: 20,
            width: 8,
            borderRadius: 4,
            background: t.cardBorder,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 22,
            top: 20,
            width: 8,
            height: `calc((100% - 40px) * ${grow})`,
            borderRadius: 4,
            background: t.accent,
          }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: items.length > 4 ? 36 : 56 }}>
          {keyed(items, 'event').map(({ item, i, key }) => {
            const at = revealAt(scene, i);
            return (
              <div key={key} style={{ position: 'relative', ...enter(frame, at) }}>
                <div
                  style={{
                    position: 'absolute',
                    left: -84,
                    top: 8,
                    width: 52,
                    height: 52,
                    borderRadius: 26,
                    background: t.bg,
                    border: `8px solid ${t.accent}`,
                    boxSizing: 'border-box',
                  }}
                />
                {item.value !== undefined ? (
                  <div
                    style={{
                      fontFamily: t.fontNumeric,
                      fontWeight: 900,
                      fontSize: Math.round(52 * t.numericScale),
                      lineHeight: 1.1,
                      color: t.accent,
                    }}
                  >
                    {item.value}
                    {scene.visual.unit ? ` ${scene.visual.unit}` : ''}
                  </div>
                ) : null}
                <div
                  style={{
                    fontFamily: t.fontBody,
                    fontWeight: 700,
                    fontSize: 50,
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
      </div>
    </SceneFrame>
  );
}
