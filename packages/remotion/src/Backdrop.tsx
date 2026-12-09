import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { beatPulse } from './camera';
import type { Template } from './templates';

/**
 * A different background for every scene in the plain styles (Clean Light, Bold Dark,
 * Chalkboard) when the scene has no picture: a glow and a few soft shapes in a layout that
 * changes per scene, drifting slowly and pulsing on beats, so no two cuts look the same.
 */

type ShapeSpec = { kind: 'circle' | 'ring' | 'square'; x: number; y: number; r: number };

/** Four layouts; scenes take turns. Kept to the edges, away from the text column's centre. */
export const BACKDROP_LAYOUTS: readonly (readonly ShapeSpec[])[] = [
  [
    { kind: 'circle', x: 980, y: 260, r: 230 },
    { kind: 'ring', x: 90, y: 1250, r: 170 },
    { kind: 'square', x: 120, y: 420, r: 70 },
  ],
  [
    { kind: 'ring', x: 120, y: 300, r: 210 },
    { kind: 'circle', x: 1000, y: 1150, r: 260 },
    { kind: 'square', x: 940, y: 560, r: 60 },
  ],
  [
    { kind: 'circle', x: 60, y: 820, r: 240 },
    { kind: 'ring', x: 960, y: 380, r: 150 },
    { kind: 'circle', x: 860, y: 1500, r: 90 },
  ],
  [
    { kind: 'square', x: 990, y: 860, r: 120 },
    { kind: 'circle', x: 160, y: 260, r: 180 },
    { kind: 'ring', x: 200, y: 1450, r: 120 },
  ],
];

/** Where the glow sits, per layout. */
const GLOWS = ['80% 15%', '15% 25%', '10% 55%', '85% 50%'] as const;

export function backdropLayout(index: number): number {
  return ((index % BACKDROP_LAYOUTS.length) + BACKDROP_LAYOUTS.length) % BACKDROP_LAYOUTS.length;
}

export function Backdrop({
  index,
  t,
  beats,
}: {
  index: number;
  t: Template;
  beats: readonly number[];
}) {
  const frame = useCurrentFrame();
  const layout = backdropLayout(index);
  const shapes = BACKDROP_LAYOUTS[layout] ?? [];
  const pulse = beatPulse(frame, beats, 14);
  const dark = t.id === 'bold-dark' || t.id === 'chalkboard';
  const tint = dark ? 0.14 : 0.1;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(70% 45% at ${GLOWS[layout]}, ${t.accent}${dark ? '26' : '1F'} 0%, transparent 70%)`,
      }}
    >
      <svg aria-hidden="true" width={1080} height={1920} style={{ position: 'absolute' }}>
        {shapes.map((s, i) => {
          const dx = Math.sin((frame + i * 40) / (50 + i * 9)) * 18;
          const dy = Math.cos((frame + i * 25) / (60 + i * 7)) * 14;
          const scale = 1 + 0.06 * pulse * (i === frame % 3 ? 1 : 0.5);
          const color = i === 1 ? t.muted : t.accent;
          const tr = `translate(${(s.x + dx).toFixed(1)} ${(s.y + dy).toFixed(1)}) scale(${scale.toFixed(3)}) rotate(${((frame / 6 + i * 30) % 360).toFixed(1)})`;
          return s.kind === 'circle' ? (
            <circle key={`${s.kind}-${s.x}`} transform={tr} r={s.r} fill={color} opacity={tint} />
          ) : s.kind === 'ring' ? (
            <circle
              key={`${s.kind}-${s.x}`}
              transform={tr}
              r={s.r}
              fill="none"
              stroke={color}
              strokeWidth={18}
              opacity={tint * 1.4}
            />
          ) : (
            <rect
              key={`${s.kind}-${s.x}`}
              transform={tr}
              x={-s.r}
              y={-s.r}
              width={s.r * 2}
              height={s.r * 2}
              rx={s.r * 0.3}
              fill={color}
              opacity={tint * 1.2}
            />
          );
        })}
      </svg>
    </AbsoluteFill>
  );
}

/**
 * Spots for beat accents: the side margins, clear of the text column, the captions and (on the
 * right) the Reels buttons, which start near y 1000.
 */
export const ACCENT_SPOTS: readonly { x: number; y: number }[] = [
  { x: 60, y: 330 },
  { x: 1020, y: 420 },
  { x: 55, y: 760 },
  { x: 1025, y: 820 },
  { x: 60, y: 1120 },
  { x: 1020, y: 300 },
];
const ACCENT_FRAMES = 16;

/** A small burst (a ring that grows and fades, plus three dots) at each beat. */
export function BeatAccents({
  index,
  t,
  beats,
}: {
  index: number;
  t: Template;
  beats: readonly number[];
}) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <svg aria-hidden="true" width={1080} height={1920} style={{ position: 'absolute' }}>
        {beats.map((b, k) => {
          const p = (frame - b) / ACCENT_FRAMES;
          if (p < 0 || p >= 1) return null;
          const spot = ACCENT_SPOTS[(index * 2 + k) % ACCENT_SPOTS.length] ?? { x: 60, y: 330 };
          const r = 14 + 34 * p;
          const o = (1 - p) ** 1.5;
          return (
            <g key={b} transform={`translate(${spot.x} ${spot.y})`} opacity={o.toFixed(3)}>
              <circle r={r} fill="none" stroke={t.accent} strokeWidth={6} />
              {[0, 1, 2].map((d) => {
                const a = (d * 2 * Math.PI) / 3 + k;
                return (
                  <circle
                    key={d}
                    cx={Math.cos(a) * (r + 16)}
                    cy={Math.sin(a) * (r + 16)}
                    r={6}
                    fill={t.accent}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
}
