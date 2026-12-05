import { interpolate, useCurrentFrame } from 'remotion';
import { enter } from '../motion';
import { Heading } from './Heading';
import { keyed, revealAt } from './reveal';
import { SceneFrame } from './SceneFrame';
import { clampLines } from './Text';
import type { SceneProps } from './types';

const DOT = 96;

/** Steps down a line: each number lights up and the line grows to the next as it is spoken. */
export function NumberedSteps({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const items = (scene.visual.items ?? []).slice(0, 5);
  const gap = items.length > 4 ? 28 : 44;
  return (
    <SceneFrame>
      <Heading text={scene.visual.text?.[0]} t={t} />
      <div style={{ display: 'flex', flexDirection: 'column', gap }}>
        {keyed(items, 'step').map(({ item, i, key }) => {
          const at = revealAt(scene, i);
          const nextAt = i + 1 < items.length ? revealAt(scene, i + 1) : at;
          const grow = interpolate(frame, [at + 4, Math.max(at + 5, nextAt)], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          return (
            <div
              key={key}
              style={{ display: 'flex', alignItems: 'flex-start', gap: 36, position: 'relative' }}
            >
              {i + 1 < items.length ? (
                <div
                  style={{
                    position: 'absolute',
                    left: DOT / 2 - 3,
                    top: DOT,
                    width: 6,
                    height: `calc((100% - ${DOT}px + ${gap}px) * ${grow})`,
                    background: t.accent,
                    opacity: 0.35,
                    borderRadius: 3,
                  }}
                />
              ) : null}
              <div
                style={{
                  flex: '0 0 auto',
                  width: DOT,
                  height: DOT,
                  borderRadius: DOT / 2,
                  background: t.accent,
                  color: t.onAccent,
                  fontFamily: t.fontNumeric,
                  fontWeight: 900,
                  fontSize: Math.round(48 * t.numericScale),
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  ...enter(frame, at),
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
                  minHeight: DOT,
                  display: 'flex',
                  alignItems: 'center',
                  ...enter(frame, at + 2),
                }}
              >
                <span style={clampLines(2)}>{item.label}</span>
              </div>
            </div>
          );
        })}
      </div>
    </SceneFrame>
  );
}
