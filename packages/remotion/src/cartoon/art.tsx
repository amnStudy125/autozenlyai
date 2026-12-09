import type { ReactElement } from 'react';

/**
 * Flat cartoon illustrations, drawn in code (our own work, no licence terms). Each draws in a
 * 200×200 box and takes `f`, the frames since the illustration appeared, for its own small
 * motion (rays turning, bars growing, coins dropping).
 */

export const INK = '#1E2A3A';
const C = {
  yellow: '#FFC53D',
  yellowDark: '#F59F00',
  orange: '#FF7A45',
  red: '#F25C54',
  pink: '#FF8FAB',
  green: '#40C057',
  greenDark: '#2B8A3E',
  mint: '#96F2D7',
  blue: '#4DABF7',
  blueDark: '#1C7ED6',
  purple: '#9775FA',
  white: '#FFFFFF',
  cream: '#FFF3D6',
  brown: '#B5651D',
};

type Art = (f: number) => ReactElement;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** 0 → 1 over `len` frames starting at `start`, eased out. */
const grow = (f: number, start: number, len: number) => 1 - (1 - clamp((f - start) / len)) ** 3;

const stroke = {
  stroke: INK,
  strokeWidth: 6,
  strokeLinejoin: 'round' as const,
  strokeLinecap: 'round' as const,
};

const lightbulb: Art = (f) => {
  const glow = 0.35 + 0.2 * Math.sin(f / 6);
  return (
    <>
      <circle cx={100} cy={80} r={78} fill={C.yellow} opacity={glow} />
      <path
        d="M100 22c-32 0-56 24-56 55 0 20 10 32 20 42 6 6 9 13 9 21h54c0-8 3-15 9-21 10-10 20-22 20-42 0-31-24-55-56-55z"
        fill={C.yellow}
        {...stroke}
      />
      <path d="M84 118c0-14 6-24 16-34 10 10 16 20 16 34" fill="none" {...stroke} strokeWidth={5} />
      <rect x={73} y={140} width={54} height={16} rx={6} fill={C.white} {...stroke} />
      <rect x={78} y={156} width={44} height={16} rx={6} fill={C.white} {...stroke} />
      <path d="M90 178h20" {...stroke} />
      <path
        d="M62 52c6-10 14-16 24-19"
        fill="none"
        stroke={C.white}
        strokeWidth={7}
        strokeLinecap="round"
      />
    </>
  );
};

const book: Art = (f) => {
  const open = grow(f, 2, 10);
  return (
    <>
      <path d="M100 52c-20-12-46-14-72-8v118c26-6 52-4 72 8z" fill={C.blue} {...stroke} />
      <path d="M100 52c20-12 46-14 72-8v118c-26-6-52-4-72 8z" fill={C.blueDark} {...stroke} />
      <g transform={`translate(100 0) scale(${0.6 + 0.4 * open} 1) translate(-100 0)`}>
        <path
          d="M100 60c-16-9-36-11-58-7v100c22-4 42-2 58 7z"
          fill={C.white}
          {...stroke}
          strokeWidth={5}
        />
        <path
          d="M100 60c16-9 36-11 58-7v100c-22-4-42-2-58 7z"
          fill={C.cream}
          {...stroke}
          strokeWidth={5}
        />
        {[80, 98, 116].map((y) => (
          <g key={y}>
            <path
              d={`M56 ${y}c12-2 22-1 32 3`}
              fill="none"
              stroke={C.blue}
              strokeWidth={5}
              strokeLinecap="round"
            />
            <path
              d={`M112 ${y + 3}c10-4 20-5 32-3`}
              fill="none"
              stroke={C.orange}
              strokeWidth={5}
              strokeLinecap="round"
            />
          </g>
        ))}
      </g>
    </>
  );
};

const RAY_ANGLES = [0, 36, 72, 108, 144, 180, 216, 252, 288, 324];

const sun: Art = (f) => (
  <>
    <g transform={`rotate(${f * 1.2} 100 100)`}>
      {RAY_ANGLES.map((angle) => (
        <rect
          key={angle}
          x={94}
          y={8}
          width={12}
          height={30}
          rx={6}
          fill={C.yellowDark}
          transform={`rotate(${angle} 100 100)`}
        />
      ))}
    </g>
    <circle cx={100} cy={100} r={52} fill={C.yellow} {...stroke} />
    <circle cx={82} cy={94} r={6} fill={INK} />
    <circle cx={118} cy={94} r={6} fill={INK} />
    <path d="M80 114c12 12 28 12 40 0" fill="none" {...stroke} />
    <circle cx={70} cy={112} r={7} fill={C.pink} opacity={0.8} />
    <circle cx={130} cy={112} r={7} fill={C.pink} opacity={0.8} />
  </>
);

const plant: Art = (f) => {
  const g = grow(f, 3, 14);
  return (
    <>
      <path d="M58 132h84l-10 52H68z" fill={C.orange} {...stroke} />
      <rect x={50} y={120} width={100} height={20} rx={8} fill={C.red} {...stroke} />
      <g transform={`translate(100 122) scale(${0.3 + 0.7 * g}) translate(-100 -122)`}>
        <path d="M100 122V58" {...stroke} stroke={C.greenDark} strokeWidth={8} />
        <path d="M100 92c-30 2-46-16-48-42 28-2 46 14 48 42z" fill={C.green} {...stroke} />
        <path d="M100 74c26 0 42-18 44-42-26 0-42 16-44 42z" fill={C.green} {...stroke} />
        <path
          d="M100 58c-4-14 0-26 10-34 6 12 4 24-10 34z"
          fill={C.mint}
          {...stroke}
          strokeWidth={5}
        />
      </g>
    </>
  );
};

const coins: Art = (f) => (
  <>
    {[0, 1, 2, 3].map((i) => {
      const drop = grow(f, i * 4, 8);
      const y = 150 - i * 24 - (1 - drop) * 80;
      return (
        <g key={i} opacity={drop}>
          <rect x={46} y={y} width={108} height={26} rx={13} fill={C.yellowDark} {...stroke} />
          <ellipse cx={100} cy={y + 2} rx={54} ry={12} fill={C.yellow} {...stroke} />
        </g>
      );
    })}
    <g opacity={grow(f, 16, 6)}>
      <circle cx={150} cy={50} r={28} fill={C.yellow} {...stroke} />
      <text
        x={150}
        y={62}
        textAnchor="middle"
        fontSize={34}
        fontWeight={900}
        fontFamily="Inter, sans-serif"
        fill={INK}
      >
        ₹
      </text>
    </g>
  </>
);

const chart: Art = (f) => {
  const bars = [44, 70, 96, 132];
  return (
    <>
      <path d="M30 172h146M30 172V30" {...stroke} fill="none" />
      {bars.map((h, i) => {
        const k = grow(f, i * 3, 9);
        return (
          <rect
            key={h}
            x={44 + i * 34}
            y={168 - h * k}
            width={24}
            height={h * k}
            rx={6}
            fill={[C.blue, C.purple, C.orange, C.green][i]}
            {...stroke}
            strokeWidth={5}
          />
        );
      })}
      <g opacity={grow(f, 12, 6)}>
        <path
          d="M40 120l40-24 30 12 54-56"
          fill="none"
          stroke={C.red}
          strokeWidth={8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M146 46h22v22"
          fill="none"
          stroke={C.red}
          strokeWidth={8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </>
  );
};

const piggy: Art = (f) => {
  const coin = grow(f, 6, 10);
  return (
    <>
      <g transform={`translate(0 ${-30 * (1 - coin)})`} opacity={1 - grow(f, 18, 4) * 0.0}>
        <circle cx={104} cy={34} r={16} fill={C.yellow} {...stroke} strokeWidth={5} />
      </g>
      <ellipse cx={100} cy={112} rx={66} ry={52} fill={C.pink} {...stroke} />
      <path d="M70 64l8-22 18 18" fill={C.pink} {...stroke} />
      <rect x={156} y={98} width={22} height={28} rx={10} fill={C.pink} {...stroke} />
      <circle cx={164} cy={110} r={3} fill={INK} />
      <circle cx={171} cy={112} r={3} fill={INK} />
      <circle cx={136} cy={96} r={6} fill={INK} />
      <path d="M90 66h28" {...stroke} strokeWidth={7} />
      <rect x={58} y={150} width={18} height={26} rx={6} fill={C.pink} {...stroke} />
      <rect x={120} y={150} width={18} height={26} rx={6} fill={C.pink} {...stroke} />
      <path d="M34 104c-12-4-16 8-8 12" fill="none" {...stroke} />
    </>
  );
};

const CALENDAR_CELLS = Array.from({ length: 9 }, (_, n) => ({
  n,
  x: 52 + (n % 3) * 38,
  y: 100 + Math.floor(n / 3) * 24,
}));

const calendar: Art = (f) => {
  const ticks = Math.floor(grow(f, 2, 14) * 6);
  return (
    <>
      <rect x={30} y={40} width={140} height={136} rx={18} fill={C.white} {...stroke} />
      <path d="M30 58c0-10 8-18 18-18h104c10 0 18 8 18 18v22H30z" fill={C.red} {...stroke} />
      <path d="M66 26v28M134 26v28" {...stroke} strokeWidth={9} />
      {CALENDAR_CELLS.map(({ x, y, n }) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width={22}
          height={14}
          rx={4}
          fill={n < ticks ? C.green : C.cream}
        />
      ))}
    </>
  );
};

const percent: Art = (f) => {
  const spin = (1 - grow(f, 0, 14)) * -90;
  return (
    <g transform={`rotate(${spin} 100 100)`}>
      <circle cx={100} cy={100} r={78} fill={C.purple} {...stroke} />
      <path d="M68 136l64-72" stroke={C.white} strokeWidth={14} strokeLinecap="round" />
      <circle cx={72} cy={72} r={16} fill={C.white} {...stroke} strokeWidth={5} />
      <circle cx={128} cy={128} r={16} fill={C.white} {...stroke} strokeWidth={5} />
    </g>
  );
};

const rupee: Art = (f) => {
  const shine = clamp((f % 40) / 14);
  return (
    <>
      <circle cx={100} cy={100} r={80} fill={C.yellowDark} {...stroke} />
      <circle cx={100} cy={100} r={62} fill={C.yellow} {...stroke} strokeWidth={5} />
      <text
        x={100}
        y={128}
        textAnchor="middle"
        fontSize={88}
        fontWeight={900}
        fontFamily="Inter, sans-serif"
        fill={INK}
      >
        ₹
      </text>
      <path
        d={`M${50 + shine * 90} 46l-30 108`}
        stroke={C.white}
        strokeWidth={10}
        opacity={0.5 * (1 - shine)}
        strokeLinecap="round"
      />
    </>
  );
};

const globe: Art = (f) => {
  const shift = (f * 0.8) % 60;
  return (
    <>
      <defs>
        <clipPath id="globe-clip">
          <circle cx={100} cy={100} r={74} />
        </clipPath>
      </defs>
      <circle cx={100} cy={100} r={74} fill={C.blue} />
      <g clipPath="url(#globe-clip)">
        {[-60, 0, 60].map((dx) => (
          <g key={dx} transform={`translate(${dx + shift} 0)`}>
            <path
              d="M40 70c14-12 34-10 40 4 4 10-6 18-2 30 4 10-8 22-22 16-12-6-26-30-16-50z"
              fill={C.green}
            />
            <path
              d="M104 56c16-6 32 2 30 16-2 12-18 10-20 22-2 10 10 24 2 34-10 10-22-6-24-22-2-18 0-44 12-50z"
              fill={C.green}
            />
          </g>
        ))}
      </g>
      <circle cx={100} cy={100} r={74} fill="none" {...stroke} />
      <path
        d="M60 52c10-8 22-12 34-12"
        fill="none"
        stroke={C.white}
        strokeWidth={7}
        strokeLinecap="round"
        opacity={0.7}
      />
    </>
  );
};

const drop: Art = (f) => {
  const wobble = Math.sin(f / 5) * 3;
  return (
    <>
      <path
        d={`M100 26c${wobble} 0 56 62 56 98a56 56 0 0 1-112 0c0-36 56-98 56-98z`}
        fill={C.blue}
        {...stroke}
      />
      <path
        d="M74 120c0 16 10 28 26 30"
        fill="none"
        stroke={C.white}
        strokeWidth={8}
        strokeLinecap="round"
        opacity={0.8}
      />
      <circle cx={84} cy={128} r={5} fill={INK} />
      <circle cx={116} cy={128} r={5} fill={INK} />
      <path d="M90 146c6 6 14 6 20 0" fill="none" {...stroke} strokeWidth={5} />
    </>
  );
};

const sparkle: Art = (f) => {
  const s = 1 + 0.08 * Math.sin(f / 5);
  const star = (cx: number, cy: number, r: number, fill: string) =>
    `M${cx} ${cy - r}C${cx + r * 0.15} ${cy - r * 0.15} ${cx + r * 0.15} ${cy - r * 0.15} ${cx + r} ${cy}C${cx + r * 0.15} ${cy + r * 0.15} ${cx + r * 0.15} ${cy + r * 0.15} ${cx} ${cy + r}C${cx - r * 0.15} ${cy + r * 0.15} ${cx - r * 0.15} ${cy + r * 0.15} ${cx - r} ${cy}C${cx - r * 0.15} ${cy - r * 0.15} ${cx - r * 0.15} ${cy - r * 0.15} ${cx} ${cy - r}z|${fill}`;
  return (
    <g transform={`translate(100 100) scale(${s}) translate(-100 -100)`}>
      {[star(96, 104, 72, C.yellow), star(156, 46, 26, C.orange), star(48, 160, 20, C.purple)].map(
        (d) => {
          const [path, fill] = d.split('|');
          return <path key={path} d={path} fill={fill} {...stroke} />;
        },
      )}
    </g>
  );
};

export const ART = {
  lightbulb,
  book,
  sun,
  plant,
  coins,
  chart,
  piggy,
  calendar,
  percent,
  rupee,
  globe,
  drop,
  sparkle,
} satisfies Record<string, Art>;

export type ArtName = keyof typeof ART;
