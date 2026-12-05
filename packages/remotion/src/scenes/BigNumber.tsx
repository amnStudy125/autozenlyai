import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { enter } from '../motion';
import { SAFE } from '../templates';
import { SceneFrame } from './SceneFrame';
import { clampLines, displayScale } from './Text';
import type { SceneProps } from './types';

/** Decimal places in the source number (capped at 2), so 3.5 counts up as 0.0 … 3.5. */
function decimals(n: number): number {
  const s = String(n);
  const dot = s.indexOf('.');
  return dot < 0 ? 0 : Math.min(2, s.length - dot - 1);
}

export function formatNumber(n: number, places: number): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  });
}

/** One huge number that counts up from zero, with its unit and a label underneath. */
export function BigNumber({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const item = scene.visual.items?.[0];
  const target = item?.value ?? 0;
  const places = decimals(target);
  const unit = scene.visual.unit ?? '';
  const progress = interpolate(frame, [4, 34], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const shown = formatNumber(target * progress, places);
  // Size from the final string so the number doesn't change size while it counts.
  const finalText = formatNumber(target, places) + unit;
  // Numerals use the sturdy numeric font at its natural size; ~0.62 em per character covers it.
  const size = Math.max(
    120,
    Math.min(300, Math.floor((1080 - SAFE.side * 2) / (finalText.length * 0.62))),
  );
  const heading = scene.visual.text?.[0];
  return (
    <SceneFrame align="center" style={{ textAlign: 'center' }}>
      {heading?.trim() ? (
        <div
          style={{
            fontFamily: t.fontBody,
            fontWeight: 700,
            fontSize: 56,
            lineHeight: 1.15,
            color: t.muted,
            marginBottom: 24,
            ...clampLines(2),
            ...enter(frame, 0),
          }}
        >
          {heading}
        </div>
      ) : null}
      <div
        style={{
          fontFamily: t.fontNumeric,
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1,
          letterSpacing: '-0.03em',
          color: t.accent,
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
          ...enter(frame, 0, 6),
        }}
      >
        {shown}
        {unit ? (
          <span style={{ fontSize: size * 0.55, marginLeft: size * 0.04 }}>{unit}</span>
        ) : null}
      </div>
      {item?.label ? (
        <div
          style={{
            marginTop: 36,
            fontFamily: t.fontDisplay,
            fontWeight: t.displayWeight,
            fontSize: Math.round(68 * displayScale(t.displayCharWidth)),
            lineHeight: 1.1,
            color: t.fg,
            ...clampLines(2),
            ...enter(frame, 20),
          }}
        >
          {item.label}
        </div>
      ) : null}
    </SceneFrame>
  );
}
