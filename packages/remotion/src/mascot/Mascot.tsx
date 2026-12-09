import type { ReactElement } from 'react';
import { useCurrentFrame } from 'remotion';
import { CAPTION_BOTTOM, CAPTION_MAX_HEIGHT } from '../Captions';
import { INK } from '../cartoon/art';
import { blinking, type Mood, mouthOpen } from './mood';

/**
 * Zeni, the AutoZenly mascot: a round mint buddy with a little leaf sprout, drawn in code (our
 * own design, no licence terms). It draws in a 200×220 box. Big shapes and a thick outline keep
 * it readable at small sizes.
 */

const C = {
  body: '#5BD6B5',
  bodyDark: '#2FB394',
  belly: '#D7F8EE',
  cheek: '#FF8FAB',
  leaf: '#40C057',
  white: '#FFFFFF',
  yellow: '#FFC53D',
  orange: '#FF7A45',
  blue: '#4DABF7',
  purple: '#9775FA',
};

const line = {
  stroke: INK,
  strokeWidth: 6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  fill: 'none',
};

type DrawOpts = { f: number; open: number; blink: boolean };

/** A smiling mouth that opens into a "D" as it speaks. */
function smile(open: number, base = 0): ReactElement {
  const depth = 6 + base + open * 12;
  return (
    <path
      d={`M84 150 Q100 ${150 + depth * 0.25} 116 150 Q${100} ${150 + depth * 1.4} 84 150 Z`}
      fill={open + base > 0.5 ? '#B4235A' : INK}
      stroke={INK}
      strokeWidth={4}
      strokeLinejoin="round"
    />
  );
}

/** Two oval eyes looking in a direction (dx, dy), or shut lines while blinking. */
function eyes(blink: boolean, dx = 0, dy = 0, r = 1): ReactElement {
  if (blink) {
    return (
      <g {...line} strokeWidth={5}>
        <path d="M70 124 Q78 128 86 124" />
        <path d="M114 124 Q122 128 130 124" />
      </g>
    );
  }
  return (
    <g>
      {[78, 122].map((x) => (
        <g key={x}>
          <ellipse cx={x + dx} cy={122 + dy} rx={8 * r} ry={11 * r} fill={INK} />
          <circle cx={x + dx + 3 * r} cy={118 + dy} r={3 * r} fill={C.white} />
        </g>
      ))}
    </g>
  );
}

function arm(d: string): ReactElement {
  return <path d={d} {...line} stroke={INK} strokeWidth={14} />;
}

function armFill(d: string): ReactElement {
  return <path d={d} {...line} stroke={C.body} strokeWidth={7} />;
}

/** A small rounded arm: drawn as a thick outline with the body colour inside. */
function limb(d: string, hand?: [number, number]): ReactElement {
  return (
    <g>
      {arm(d)}
      {armFill(d)}
      {hand ? (
        <circle cx={hand[0]} cy={hand[1]} r={9} fill={C.body} stroke={INK} strokeWidth={5} />
      ) : null}
    </g>
  );
}

function body(f: number): ReactElement {
  const sway = Math.sin(f / 16) * 6;
  return (
    <g>
      {/* feet */}
      <ellipse cx={78} cy={204} rx={16} ry={9} fill={C.bodyDark} stroke={INK} strokeWidth={5} />
      <ellipse cx={122} cy={204} rx={16} ry={9} fill={C.bodyDark} stroke={INK} strokeWidth={5} />
      {/* sprout */}
      <g transform={`rotate(${sway.toFixed(2)} 100 54)`}>
        <path d="M100 56 Q98 40 102 28" {...line} strokeWidth={5} />
        <path
          d="M102 32 Q86 14 70 22 Q82 40 102 32 Z"
          fill={C.leaf}
          stroke={INK}
          strokeWidth={5}
          strokeLinejoin="round"
        />
        <path
          d="M102 30 Q116 10 134 16 Q124 36 102 30 Z"
          fill={C.leaf}
          stroke={INK}
          strokeWidth={5}
          strokeLinejoin="round"
        />
      </g>
      {/* body */}
      <path
        d="M100 54 C150 54 172 94 172 136 C172 180 140 202 100 202 C60 202 28 180 28 136 C28 94 50 54 100 54 Z"
        fill={C.body}
        stroke={INK}
        strokeWidth={6}
      />
      <ellipse cx={100} cy={172} rx={40} ry={24} fill={C.belly} />
      <path
        d="M50 102 Q60 76 86 66"
        stroke={C.white}
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
        opacity={0.6}
      />
      {/* cheeks */}
      <ellipse cx={62} cy={146} rx={10} ry={6} fill={C.cheek} opacity={0.85} />
      <ellipse cx={138} cy={146} rx={10} ry={6} fill={C.cheek} opacity={0.85} />
    </g>
  );
}

const DRAW: Record<Mood, (o: DrawOpts) => ReactElement> = {
  happy: ({ f, open, blink }) => {
    const wave = Math.sin(f / 5) * 10;
    return (
      <>
        {limb('M34 150 Q22 170 28 186', [28, 186])}
        {limb(`M166 140 Q186 ${118 + wave} 182 ${96 + wave}`, [182, 96 + wave])}
        {body(f)}
        {eyes(blink)}
        {smile(open)}
      </>
    );
  },
  thinking: ({ f, open, blink }) => {
    const dots = [0, 1, 2].map((i) => 0.4 + 0.6 * Math.max(0, Math.sin(f / 8 - i * 0.9)));
    return (
      <>
        {limb('M34 150 Q22 170 28 186', [28, 186])}
        {body(f)}
        {/* hand on chin */}
        {limb('M160 170 Q150 176 130 168', [126, 166])}
        <g {...line} strokeWidth={5}>
          <path d="M68 102 Q78 96 88 102" />
          <path d="M112 98 Q122 90 132 96" />
        </g>
        {eyes(blink, 4, -4)}
        <ellipse cx={104} cy={152} rx={6} ry={2.5 + open * 5} fill={INK} />
        {[0, 1, 2].map((i) => (
          <circle
            key={i}
            cx={150 + i * 16}
            cy={52 - i * 14}
            r={5 + i * 3}
            fill={C.white}
            stroke={INK}
            strokeWidth={4}
            opacity={dots[i]}
          />
        ))}
      </>
    );
  },
  surprised: ({ f, open, blink }) => {
    const shake = Math.sin(f / 2) * (f < 12 ? 3 : 0);
    return (
      <g transform={`translate(${shake.toFixed(2)} 0)`}>
        {limb('M34 136 Q14 124 12 104', [12, 104])}
        {limb('M166 136 Q186 124 188 104', [188, 104])}
        {body(f)}
        <g {...line} strokeWidth={5}>
          <path d="M66 98 Q78 88 90 98" />
          <path d="M110 98 Q122 88 134 98" />
        </g>
        {blink ? (
          eyes(true)
        ) : (
          <g>
            {[78, 122].map((x) => (
              <g key={x}>
                <circle cx={x} cy={122} r={13} fill={C.white} stroke={INK} strokeWidth={4} />
                <circle cx={x} cy={123} r={6} fill={INK} />
              </g>
            ))}
          </g>
        )}
        <ellipse
          cx={100}
          cy={156}
          rx={8 + open * 2}
          ry={10 + open * 4}
          fill="#B4235A"
          stroke={INK}
          strokeWidth={4}
        />
        <g fill={C.yellow} stroke={INK} strokeWidth={3}>
          <path d="M30 70 l4 -12 l4 12 l-4 4 z" />
          <path d="M168 66 l4 -12 l4 12 l-4 4 z" />
        </g>
      </g>
    );
  },
  explaining: ({ f, open, blink }) => {
    const point = Math.sin(f / 10) * 4;
    return (
      <>
        {/* pointing up and left, towards the illustration */}
        {limb(`M36 128 Q16 ${104 + point} ${8} ${80 + point}`, [8, 80 + point])}
        {limb('M166 150 Q178 170 172 186', [172, 186])}
        {body(f)}
        <g {...line} strokeWidth={5}>
          <path d="M66 102 Q76 96 86 100" />
          <path d="M114 100 Q124 96 134 102" />
        </g>
        {eyes(blink, -4, -3)}
        {smile(open, 0.2)}
      </>
    );
  },
  celebrating: ({ f, open, blink: _blink }) => {
    const wave = Math.sin(f / 4) * 8;
    const bits = [
      { x: 20, y: 40, c: C.yellow, s: 0 },
      { x: 176, y: 30, c: C.orange, s: 1 },
      { x: 40, y: 10, c: C.blue, s: 2 },
      { x: 156, y: 70, c: C.purple, s: 3 },
      { x: 186, y: 112, c: C.yellow, s: 4 },
      { x: 10, y: 96, c: C.orange, s: 5 },
    ];
    return (
      <>
        {bits.map((b) => {
          const y = b.y + ((f * 1.5 + b.s * 13) % 40) - 10;
          return (
            <rect
              key={b.s}
              x={b.x}
              y={y}
              width={10}
              height={6}
              rx={2}
              fill={b.c}
              transform={`rotate(${(f * 6 + b.s * 40) % 360} ${b.x + 5} ${y + 3})`}
            />
          );
        })}
        {limb(`M36 128 Q16 ${100 + wave} 22 ${74 + wave}`, [22, 74 + wave])}
        {limb(`M164 128 Q184 ${100 - wave} 178 ${74 - wave}`, [178, 74 - wave])}
        {body(f)}
        <g {...line} strokeWidth={5}>
          <path d="M68 126 Q78 112 88 126" />
          <path d="M112 126 Q122 112 132 126" />
        </g>
        {smile(open, 0.6)}
      </>
    );
  },
};

/** Zeni's drawing for one frame: `f` frames into the scene, mouth `open` (0..1). */
export function drawMascot(mood: Mood, f: number, open: number, blink: boolean): ReactElement {
  return DRAW[mood]({ f, open, blink });
}

/**
 * Where Zeni stands in styles without a big illustration: bottom-left (Instagram Reels and
 * Shorts put their like and share buttons on the right), with a clear gap above even a
 * two-line caption.
 */
export const MASCOT_CORNER = {
  left: 40,
  bottom: CAPTION_BOTTOM + CAPTION_MAX_HEIGHT + 40,
} as const;

const backOut = (p: number) => {
  const t = Math.min(1, Math.max(0, p)) - 1;
  return 1 + 2.4 * t ** 3 + 1.4 * t ** 2;
};

/**
 * Zeni on screen: pops in a few frames into the scene, bobs while idle, blinks, and moves its
 * mouth with the spoken words (`wordFrames`, frames from the scene start).
 */
export function Mascot({
  mood,
  size,
  wordFrames,
  seed = 0,
  delay = 8,
  flip = false,
}: {
  mood: Mood;
  size: number;
  wordFrames: readonly number[];
  seed?: number;
  delay?: number;
  flip?: boolean;
}) {
  const frame = useCurrentFrame();
  const f = frame - delay;
  if (f < 0) return null;
  const pop = backOut(f / 12);
  const bob = Math.sin(f / 14) * 6;
  const open = mouthOpen(frame, wordFrames);
  return (
    <div style={{ width: size, height: size * 1.1, position: 'relative' }}>
      <div
        style={{
          position: 'absolute',
          left: size * 0.25,
          right: size * 0.25,
          bottom: 0,
          height: size * 0.07,
          borderRadius: '50%',
          background: 'rgba(30,42,58,0.18)',
          transform: `scale(${(pop * (1 - bob / 50)).toFixed(4)})`,
        }}
      />
      <svg
        aria-hidden="true"
        width={size}
        height={size * 1.1}
        viewBox="0 0 200 220"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          overflow: 'visible',
          transform: `translateY(${(bob - 4).toFixed(2)}px) scale(${flip ? -pop : pop}, ${pop})`,
          transformOrigin: '50% 95%',
        }}
      >
        {drawMascot(mood, f, open, blinking(frame, seed))}
      </svg>
    </div>
  );
}
