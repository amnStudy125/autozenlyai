import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { enter } from '../motion';
import { formatNumber } from './BigNumber';
import { Heading } from './Heading';
import { keyed, revealAt } from './reveal';
import { SceneFrame } from './SceneFrame';
import { clampLines } from './Text';
import type { SceneProps } from './types';

/** Horizontal bars scaled to the largest value; each grows in as it is spoken. */
export function BarChart({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const items = (scene.visual.items ?? []).slice(0, 5);
  const max = Math.max(1e-9, ...items.map((it) => it.value ?? 0));
  const unit = scene.visual.unit ?? '';
  const places = items.some((it) => !Number.isInteger(it.value ?? 0)) ? 1 : 0;
  const top = items.reduce(
    (best, it, i) => ((it.value ?? 0) > (items[best]?.value ?? 0) ? i : best),
    0,
  );
  return (
    <SceneFrame>
      <Heading text={scene.visual.text?.[0]} t={t} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: items.length > 4 ? 30 : 44 }}>
        {keyed(items, 'bar').map(({ item, i, key }) => {
          const at = revealAt(scene, i);
          const grow = interpolate(frame, [at, at + 18], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
            easing: Easing.out(Easing.cubic),
          });
          const value = item.value ?? 0;
          const share = value / max;
          return (
            <div key={key} style={{ ...enter(frame, at, 6) }}>
              <div
                style={{
                  fontFamily: t.fontBody,
                  fontWeight: 700,
                  fontSize: 44,
                  lineHeight: 1.15,
                  color: t.fg,
                  marginBottom: 12,
                  ...clampLines(1),
                }}
              >
                {item.label}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
                <div style={{ flex: '1 1 auto', height: 72, position: 'relative' }}>
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 18,
                      background: t.cardBorder,
                      opacity: 0.6,
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: `${Math.max(3, share * 100) * grow}%`,
                      borderRadius: 18,
                      background: i === top ? t.accent : t.muted,
                    }}
                  />
                </div>
                <div
                  style={{
                    flex: '0 0 auto',
                    minWidth: 150,
                    textAlign: 'right',
                    fontFamily: t.fontNumeric,
                    fontWeight: 900,
                    fontSize: Math.round(52 * t.numericScale),
                    color: i === top ? t.accent : t.fg,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {formatNumber(value * grow, places)}
                  {unit}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </SceneFrame>
  );
}
