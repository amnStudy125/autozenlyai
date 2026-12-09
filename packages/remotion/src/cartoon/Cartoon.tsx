import type { ReactNode } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { enter } from '../motion';
import { SceneFrame } from '../scenes/SceneFrame';
import { fitSize } from '../scenes/Text';
import type { SceneProps } from '../scenes/types';
import { SAFE } from '../templates';
import { ART, type ArtName, INK } from './art';
import { pickArt } from './pick';

/** Background palettes; scenes take turns so cuts feel fresh. */
export const SKIES = [
  { top: '#BDE7FF', bottom: '#FFF6E5', far: '#B2F2BB', near: '#69DB7C', sun: '#FFD43B' },
  { top: '#FFD8C2', bottom: '#FFF6E5', far: '#FFC9A8', near: '#FF9F7A', sun: '#FFE066' },
  { top: '#C3FAE8', bottom: '#FFF6E5', far: '#96F2D7', near: '#38D9A9', sun: '#FFF3BF' },
  { top: '#D0BFFF', bottom: '#FFF0F6', far: '#E5DBFF', near: '#B197FC', sun: '#FFE8CC' },
  { top: '#A5D8FF', bottom: '#E7F5FF', far: '#99E9F2', near: '#3BC9DB', sun: '#FFEC99' },
] as const;

/** Hill shapes (far row, near row); scenes take turns, offset from the sky so pairs vary. */
export const HILLS = [
  [
    'M-200 1560c220-140 420-140 620-30s420 120 640-20 400-60 300 40V1920H-200z',
    'M-200 1700c260-110 480-80 700 10s460 60 700-40 300 0 200 30V1920H-200z',
  ],
  [
    'M-200 1500c180-60 360-200 560-120s380 160 600 60 420-120 320 0V1920H-200z',
    'M-200 1660c320-40 520-160 760-60s420 80 640 20 200 10 100 40V1920H-200z',
  ],
  [
    'M-200 1600c300-180 520-60 700-120s360-140 580-20 300 60 200 80V1920H-200z',
    'M-200 1740c200-90 400-30 620-80s440-90 680 0 200 20 100 30V1920H-200z',
  ],
] as const;

/** Cloud layouts per scene. */
const CLOUD_SETS = [
  [
    [90, 150, 1.6],
    [620, 330, 1.2],
    [340, 70, 0.9],
  ],
  [
    [700, 120, 1.4],
    [120, 380, 1.0],
    [460, 250, 0.8],
  ],
  [
    [300, 180, 1.8],
    [820, 420, 0.9],
    [40, 60, 1.0],
  ],
] as const;

/** How far the layers drift across a scene, in px: far layers move less (parallax). */
export const DRIFT = { clouds: 90, sun: 24, far: 30, near: 70 } as const;

/** A layer's sideways offset at `frame` of a scene, for a layer that drifts `px` in total. */
export function drift(frame: number, durationFrames: number, px: number, dir = 1): number {
  const p = interpolate(frame, [0, Math.max(1, durationFrames)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return dir * (p - 0.5) * px;
}

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M30 60c-18 0-30-12-30-26s14-26 30-24c6-14 20-22 36-20 14 2 26 12 30 26 16 0 28 12 28 24s-12 20-28 20z"
        fill="#FFFFFF"
        opacity={0.95}
      />
    </g>
  );
}

/** A flat landscape: sky, sun, clouds and two rows of hills, each drifting at its own speed. */
export function CartoonBackground({
  index,
  durationFrames,
}: {
  index: number;
  durationFrames: number;
}) {
  const frame = useCurrentFrame();
  const sky = SKIES[index % SKIES.length] ?? SKIES[0];
  const hills = HILLS[(index + Math.floor(index / SKIES.length)) % HILLS.length] ?? HILLS[0];
  const clouds = CLOUD_SETS[(index * 2) % CLOUD_SETS.length] ?? CLOUD_SETS[0];
  const dir = index % 2 === 0 ? 1 : -1;
  const d = (px: number) => drift(frame, durationFrames, px, dir);
  return (
    <AbsoluteFill
      style={{ background: `linear-gradient(180deg, ${sky.top} 0%, ${sky.bottom} 62%)` }}
    >
      <svg
        aria-hidden="true"
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: 'absolute' }}
      >
        <g transform={`translate(${d(DRIFT.sun)} 0)`}>
          <circle cx={index % 2 === 0 ? 860 : 220} cy={230} r={110} fill={sky.sun} opacity={0.9} />
        </g>
        <g transform={`translate(${d(DRIFT.clouds)} 0)`}>
          {clouds.map(([x, y, s]) => (
            <Cloud key={`${x}-${y}`} x={x} y={y} s={s} />
          ))}
        </g>
        <g transform={`translate(${d(DRIFT.far)} 0)`}>
          <path d={hills[0]} fill={sky.far} />
        </g>
        <g transform={`translate(${d(DRIFT.near)} 0)`}>
          <path d={hills[1]} fill={sky.near} />
        </g>
      </svg>
    </AbsoluteFill>
  );
}

/** Back-out easing for the bounce in. */
function backOut(p: number): number {
  const c = 1.7;
  const x = Math.min(1, Math.max(0, p)) - 1;
  return 1 + (c + 1) * x ** 3 + c * x ** 2;
}

/** An illustration popping in with a bounce, then floating gently, on a soft shadow. */
export function Illustration({
  name,
  size,
  delay = 0,
}: {
  name: ArtName;
  size: number;
  delay?: number;
}) {
  const frame = useCurrentFrame();
  const f = frame - delay;
  const pop = f < 0 ? 0 : backOut(f / 14);
  const float = Math.sin(f / 18) * 10;
  const tilt = Math.sin(f / 24) * 2;
  const Art = ART[name];
  return (
    <div style={{ width: size, height: size * 1.05, position: 'relative', opacity: f < 0 ? 0 : 1 }}>
      <div
        style={{
          position: 'absolute',
          left: size * 0.22,
          right: size * 0.22,
          bottom: 0,
          height: size * 0.08,
          borderRadius: '50%',
          background: 'rgba(30,42,58,0.18)',
          transform: `scale(${(pop * (1 - float / 60)).toFixed(4)})`,
        }}
      />
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox="0 0 200 200"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          transform: `translateY(${float.toFixed(2)}px) rotate(${tilt.toFixed(2)}deg) scale(${pop.toFixed(4)})`,
          transformOrigin: '50% 90%',
          overflow: 'visible',
        }}
      >
        {Art(Math.max(0, f))}
      </svg>
    </div>
  );
}

/**
 * The Flat Cartoon layout for statement-style scenes (title, big statement, quote, closing): a
 * big illustration with the headline under it, above the captions.
 */
export function CartoonStatement({
  scene,
  t,
  art,
  side,
}: SceneProps & { art?: ArtName | null; side?: ReactNode }) {
  const frame = useCurrentFrame();
  const lines = (scene.visual.text ?? []).slice(0, 2);
  const size = fitSize(lines, 92, 1080 - SAFE.side * 2, t.displayCharWidth);
  return (
    <SceneFrame bottom={680} align="center" style={{ textAlign: 'center' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'flex-end',
          gap: 8,
          marginBottom: 36,
        }}
      >
        {/* Big, to fill the frame; with the mascot beside it, a little smaller to make room. */}
        <Illustration name={art ?? pickArt(scene)} size={side ? 520 : 600} />
        {side}
      </div>
      {lines.map((line, i) => (
        <div
          key={line}
          style={{
            fontFamily: t.fontDisplay,
            fontWeight: t.displayWeight,
            fontSize: size,
            lineHeight: 1.1,
            letterSpacing: '-0.015em',
            color: i === lines.length - 1 && lines.length > 1 ? t.accent : INK,
            ...enter(frame, 8 + i * 6),
          }}
        >
          {line}
        </div>
      ))}
    </SceneFrame>
  );
}

/** Scene types drawn with the big-illustration layout in the Flat Cartoon template. */
export const CARTOON_STATEMENT_TYPES = new Set([
  'title_card',
  'big_statement',
  'quote',
  'closing_cta',
]);
