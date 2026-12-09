import type { ReactNode } from 'react';
import { AbsoluteFill, Img, useCurrentFrame } from 'remotion';
import { fitSize } from '../scenes/Text';
import type { SceneProps } from '../scenes/types';
import { SAFE, type Template, TYPEWRITER } from '../templates';
import { placeIn } from './places';

/**
 * The Documentary style, drawn in code: paper with film grain, scene photos as cut-out cards
 * with a slow Ken Burns move, a map that zooms to a pin for place names, marker highlights and
 * hand-drawn underlines and circles that draw on, and typewriter lower-third titles.
 */

/** Statement-style scenes that get the photo-card layout. */
export const DOC_STATEMENT_TYPES: ReadonlySet<string> = new Set([
  'title_card',
  'big_statement',
  'quote',
  'closing_cta',
]);

type Box = { x: number; y: number; w: number; h: number };

/** Zeni's size in the Documentary layout (the Mascot box is size × 1.1 tall). */
export const DOC_MASCOT_SIZE = 220;
/** Where Instagram Reels and Shorts draw their like/comment/share column (right edge, lower half). */
export const REELS_BUTTONS: Box = { x: 930, y: 1000, w: 150, h: 700 };

/**
 * The Documentary statement layout. Without Zeni the photo card is centred; with Zeni the card
 * narrows and moves left, and Zeni stands beside it at the card's bottom-right, above the text
 * block, so Zeni never covers the title bar, headline, circle or captions, nor sits under the
 * Reels buttons.
 */
export function docLayout(withMascot: boolean): { card: Box; text: Box; mascot: Box | null } {
  const top = SAFE.top + 10;
  const text: Box = { x: SAFE.side, y: SAFE.top + 790, w: 1080 - SAFE.side * 2, h: 400 };
  if (!withMascot) return { card: { x: 150, y: top, w: 780, h: 720 }, text, mascot: null };
  const card: Box = { x: 60, y: top, w: 660, h: 720 };
  const mh = Math.round(DOC_MASCOT_SIZE * 1.1);
  return {
    card,
    text,
    mascot: { x: card.x + card.w + 30, y: card.y + card.h - mh, w: DOC_MASCOT_SIZE, h: mh },
  };
}

/** Paper tones; scenes take turns so cuts don't look the same. */
export const PAPERS = ['#F2EBDD', '#EFE4CF', '#F4EEE6', '#EAE2D2'] as const;

const INK = '#221E1A';
const RED = '#B23A2E';
const MARKER = 'rgba(242,193,78,0.75)';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (p: number) => 1 - (1 - clamp01(p)) ** 3;
/** 0 → 1 over `len` frames from `start`, eased. */
export const drawOn = (frame: number, start: number, len: number) => easeOut((frame - start) / len);

/** Characters of `text` typed by `frame` (about one every 1.5 frames after `start`). */
export function typed(text: string, frame: number, start = 6, perChar = 1.5): string {
  const n = Math.max(0, Math.floor((frame - start) / perChar));
  return [...text].slice(0, n).join('');
}

/** Paper with fibres, a soft vignette and film grain that shifts every couple of frames. */
export function DocPaper({ index }: { index: number }) {
  const frame = useCurrentFrame();
  const seed = (Math.floor(frame / 2) + index * 7) % 50;
  return (
    <AbsoluteFill style={{ background: PAPERS[index % PAPERS.length] }}>
      <svg aria-hidden="true" width={1080} height={1920} style={{ position: 'absolute' }}>
        <filter id={`paper-${index}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={3} seed={index + 3} />
          <feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.37  0 0 0 0 0.27  0 0 0 0.10 0" />
        </filter>
        <filter id={`grain-${index}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={1} seed={seed} />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.09 0" />
        </filter>
        <rect width={1080} height={1920} filter={`url(#paper-${index})`} />
        <rect width={1080} height={1920} filter={`url(#grain-${index})`} />
      </svg>
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(120% 80% at 50% 45%, rgba(0,0,0,0) 55%, rgba(60,40,20,0.22) 100%)',
        }}
      />
    </AbsoluteFill>
  );
}

/** A slow pan and zoom inside the card, a different direction per scene. */
function cardKenBurns(frame: number, dur: number, variant: number): string {
  const t = clamp01(frame / Math.max(1, dur));
  const scale = 1.06 + 0.12 * t;
  const dir = variant % 2 === 0 ? 1 : -1;
  return `scale(${scale.toFixed(4)}) translate(${(dir * (-18 + 36 * t)).toFixed(2)}px, ${(-10 + 20 * t).toFixed(2)}px)`;
}

/** A drawn stand-in when there's no photo: a sepia "photo" with hills, sun and a label. */
function Placeholder({ label, variant }: { label: string; variant: number }) {
  const tones = [
    ['#C9B79A', '#A8916E', '#7E6A4E'],
    ['#B9C1B0', '#8F9C86', '#66735E'],
    ['#C7B2A3', '#A88C7A', '#7C6152'],
  ][variant % 3] as [string, string, string];
  return (
    <svg aria-hidden="true" viewBox="0 0 760 700" width="100%" height="100%">
      <rect width={760} height={700} fill={tones[0]} />
      <circle cx={variant % 2 ? 200 : 560} cy={190} r={70} fill="#EFE3C8" opacity={0.9} />
      <path d="M0 470 Q160 330 330 430 T760 380 V700 H0 Z" fill={tones[1]} />
      <path d="M0 560 Q200 460 420 540 T760 520 V700 H0 Z" fill={tones[2]} />
      <rect
        x={40}
        y={600}
        width={Math.min(680, 40 + label.length * 22)}
        height={56}
        fill="rgba(34,30,26,0.75)"
      />
      <text x={60} y={638} fontFamily={TYPEWRITER} fontSize={30} fill="#FBF7EE">
        {label.toUpperCase()}
      </text>
    </svg>
  );
}

/** A paper map zooming in on a dropped pin, labelled with the place (drawn, not to scale). */
export function MapCard({ place, variant }: { place: string; variant: number }) {
  const frame = useCurrentFrame();
  const zoom = 1 + 0.7 * easeOut((frame - 4) / 60);
  const pin = drawOn(frame, 26, 10);
  const px = 380 + (variant % 2 ? -60 : 70);
  const py = 330 + (variant % 3) * 20;
  return (
    <svg aria-hidden="true" viewBox="0 0 760 700" width="100%" height="100%">
      <rect width={760} height={700} fill="#E9DFC7" />
      <g transform={`translate(${px} ${py}) scale(${zoom.toFixed(4)}) translate(${-px} ${-py})`}>
        <rect width={760} height={700} fill="#CFE0DF" />
        {/* land */}
        <path
          d="M60 160 Q140 80 260 120 T470 110 Q590 90 680 170 Q720 260 650 330 Q600 420 660 520 Q600 640 470 600 Q380 560 330 620 Q220 660 150 560 Q60 470 110 380 Q40 290 60 160 Z"
          fill="#E9DFC7"
          stroke="#A8916E"
          strokeWidth={4}
        />
        <path
          d="M300 260 Q360 230 420 270 Q470 330 430 400 Q380 450 330 410 Q280 350 300 260 Z"
          fill="#DCCCAA"
          stroke="#A8916E"
          strokeWidth={3}
          strokeDasharray="10 8"
        />
        {/* grid lines */}
        <g stroke="#A8916E" strokeWidth={1.5} opacity={0.45}>
          {[100, 220, 340, 460, 580].map((y) => (
            <line key={`h${y}`} x1={0} x2={760} y1={y} y2={y} />
          ))}
          {[120, 260, 400, 540, 680].map((x) => (
            <line key={`v${x}`} y1={0} y2={700} x1={x} x2={x} />
          ))}
        </g>
        <path
          d={`M120 520 Q260 470 ${px} ${py}`}
          fill="none"
          stroke={RED}
          strokeWidth={5}
          strokeDasharray="14 12"
          opacity={0.8}
        />
      </g>
      {/* pin drops in */}
      <g
        transform={`translate(380 ${300 - 60 * (1 - pin)}) scale(${pin.toFixed(3)})`}
        opacity={pin}
      >
        <path
          d="M0 0 C-28 -40 -28 -70 0 -76 C28 -70 28 -40 0 0 Z"
          fill={RED}
          stroke={INK}
          strokeWidth={4}
        />
        <circle cx={0} cy={-50} r={10} fill="#FBF7EE" />
      </g>
      <rect x={40} y={600} width={Math.min(680, 60 + place.length * 24)} height={60} fill={INK} />
      <text x={64} y={641} fontFamily={TYPEWRITER} fontSize={34} fontWeight={700} fill="#FBF7EE">
        {typed(place.toUpperCase(), frame, 20, 2)}
      </text>
    </svg>
  );
}

/**
 * The scene photo as a cut-out card: white border, slight tilt, drop shadow, sliding in, with
 * the photo moving slowly inside. A map replaces it when the scene names a place.
 */
export function PhotoCard({
  src,
  credit,
  label,
  place,
  durationFrames,
  variant,
  width = 780,
  height = 720,
}: {
  src?: string;
  credit?: string;
  label: string;
  place: string | null;
  durationFrames: number;
  variant: number;
  width?: number;
  height?: number;
}) {
  const frame = useCurrentFrame();
  const enter = easeOut(frame / 16);
  const tilt = (variant % 2 ? 2.2 : -2.2) * (0.6 + 0.4 * enter);
  return (
    <div
      style={{
        width,
        height,
        boxSizing: 'border-box',
        padding: 18,
        background: '#FFFDF8',
        boxShadow: '0 22px 50px rgba(34,30,26,0.30), 0 2px 0 rgba(34,30,26,0.08)',
        transform: `translateY(${(40 * (1 - enter)).toFixed(2)}px) rotate(${tilt.toFixed(2)}deg)`,
        opacity: enter,
        position: 'relative',
      }}
    >
      {/* a strip of tape on top */}
      <div
        style={{
          position: 'absolute',
          top: -22,
          left: '50%',
          width: 170,
          height: 44,
          marginLeft: -85,
          background: 'rgba(235,222,190,0.85)',
          transform: `rotate(${variant % 2 ? -3 : 3}deg)`,
          zIndex: 2,
        }}
      />
      <div style={{ width: '100%', height: '100%', overflow: 'hidden', position: 'relative' }}>
        {place ? (
          <MapCard place={place} variant={variant} />
        ) : src ? (
          <Img
            src={src}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: 'sepia(0.18) contrast(1.05)',
              transform: cardKenBurns(frame, durationFrames, variant),
            }}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              transform: cardKenBurns(frame, durationFrames, variant),
            }}
          >
            <Placeholder label={label} variant={variant} />
          </div>
        )}
      </div>
      {credit && src && !place ? (
        <div
          style={{
            position: 'absolute',
            right: 26,
            bottom: 26,
            fontFamily: TYPEWRITER,
            fontSize: 20,
            color: '#FBF7EE',
            background: 'rgba(34,30,26,0.6)',
            padding: '2px 8px',
          }}
        >
          {credit}
        </div>
      ) : null}
    </div>
  );
}

/** A wobbly hand-drawn underline that draws on from left to right. */
export function DrawnUnderline({
  width,
  progress,
  color = RED,
}: {
  width: number;
  progress: number;
  color?: string;
}) {
  const d = `M4 14 C ${width * 0.25} 4, ${width * 0.5} 20, ${width * 0.75} 9 S ${width - 6} 12, ${width - 4} 8`;
  const len = width * 1.08;
  return (
    <svg
      aria-hidden="true"
      width={width}
      height={24}
      style={{ display: 'block', margin: '0 auto', overflow: 'visible' }}
    >
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={7}
        strokeLinecap="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - progress)}
      />
    </svg>
  );
}

/** A loose hand-drawn ellipse around the content, drawing on clockwise. */
export function DrawnCircle({
  width,
  height,
  progress,
}: {
  width: number;
  height: number;
  progress: number;
}) {
  const rx = width / 2;
  const ry = height / 2;
  const d = `M ${rx * 0.2} ${ry * 0.55} C ${rx * 0.1} ${-ry * 0.05}, ${rx * 1.9} ${-ry * 0.1}, ${rx * 1.95} ${ry * 0.95} C ${rx * 2} ${ry * 1.9}, ${rx * 0.05} ${ry * 2.05}, ${rx * 0.02} ${ry * 1.05} C 0 ${ry * 0.5}, ${rx * 0.6} ${ry * 0.12}, ${rx * 1.1} ${ry * 0.1}`;
  const len = Math.PI * (rx + ry) * 1.25;
  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}
    >
      <path
        d={d}
        fill="none"
        stroke={RED}
        strokeWidth={7}
        strokeLinecap="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - progress)}
      />
    </svg>
  );
}

/** A typewriter lower-third: a red kicker tag and the text typing out on a dark strip. */
export function LowerThird({ kicker, text, t }: { kicker: string; text: string; t: Template }) {
  const frame = useCurrentFrame();
  const shown = typed(text, frame, 10, 1.4);
  const caret = Math.floor(frame / 8) % 2 === 0 && shown.length < text.length + 6;
  const slide = easeOut((frame - 2) / 12);
  return (
    <div
      style={{
        transform: `translateX(${(-60 * (1 - slide)).toFixed(1)}px)`,
        opacity: slide,
        textAlign: 'left',
      }}
    >
      <span
        style={{
          display: 'inline-block',
          background: RED,
          color: '#FFFFFF',
          fontFamily: TYPEWRITER,
          fontWeight: 700,
          fontSize: 30,
          letterSpacing: 3,
          padding: '6px 16px',
        }}
      >
        {kicker.toUpperCase()}
      </span>
      <div
        style={{
          background: 'rgba(34,30,26,0.92)',
          color: '#FBF7EE',
          fontFamily: TYPEWRITER,
          fontWeight: 700,
          fontSize: fitSize([text], 64, 860, 0.62),
          lineHeight: 1.2,
          padding: '18px 26px 22px',
          minHeight: 80,
          maxWidth: 920,
        }}
      >
        {shown}
        <span style={{ opacity: caret ? 1 : 0, color: t.caption.highlight }}>▍</span>
      </div>
    </div>
  );
}

/**
 * The Documentary layout for title, statement, quote and closing scenes: the photo card (or a
 * map for a place name) in the top half, and below it a typewriter lower-third (title), a
 * headline with a marker highlight and a drawn underline (statement), or a circled closing line.
 */
export function DocStatement({
  scene,
  t,
  photo,
  credit,
  variant,
  side,
}: SceneProps & { photo?: string; credit?: string; variant: number; side?: ReactNode }) {
  const box = docLayout(Boolean(side));
  const frame = useCurrentFrame();
  const lines = (scene.visual.text ?? []).slice(0, 2);
  const all = lines.join(' ');
  const place = placeIn(all);
  const kind = scene.visual.type;
  const label = all.split(/\s+/).slice(0, 3).join(' ');
  const size = fitSize(lines, kind === 'quote' ? 70 : 84, 920, t.displayCharWidth);
  const head = (
    <div
      style={{
        position: 'relative',
        display: 'inline-block',
        padding: kind === 'closing_cta' ? '18px 44px' : 0,
      }}
    >
      {lines.map((line, i) => {
        const first = i === 0 && kind === 'big_statement';
        const reveal = drawOn(frame, 8 + i * 6, 12);
        return (
          <div
            key={line}
            style={{
              position: 'relative',
              fontFamily: t.fontDisplay,
              fontWeight: t.displayWeight,
              fontStyle: kind === 'quote' ? 'italic' : 'normal',
              fontSize: size,
              lineHeight: 1.15,
              color: t.fg,
              opacity: reveal,
              transform: `translateY(${(14 * (1 - reveal)).toFixed(1)}px)`,
            }}
          >
            {first ? (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: -10,
                  right: -10,
                  top: '18%',
                  bottom: '6%',
                  background: MARKER,
                  transformOrigin: 'left center',
                  transform: `scaleX(${drawOn(frame, 14, 14).toFixed(3)}) rotate(-0.6deg)`,
                  zIndex: 0,
                }}
              />
            ) : null}
            <span style={{ position: 'relative' }}>
              {kind === 'quote' && i === 0 ? '“' : ''}
              {line}
              {kind === 'quote' && i === lines.length - 1 ? '”' : ''}
            </span>
          </div>
        );
      })}
      {kind === 'closing_cta' ? (
        <DrawnCircle
          width={Math.min(980, 560 + all.length * 10)}
          height={lines.length * size * 1.15 + 40}
          progress={drawOn(frame, 16, 22)}
        />
      ) : null}
    </div>
  );
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: box.card.x, top: box.card.y }}>
        <PhotoCard
          {...(photo ? { src: photo } : {})}
          {...(credit ? { credit } : {})}
          label={label}
          place={place}
          durationFrames={scene.durationFrames}
          variant={variant}
          width={box.card.w}
          height={box.card.h}
        />
      </div>
      {side && box.mascot ? (
        <div style={{ position: 'absolute', left: box.mascot.x, top: box.mascot.y }}>{side}</div>
      ) : null}
      <div
        style={{
          position: 'absolute',
          top: box.text.y,
          left: box.text.x,
          width: box.text.w,
          textAlign: kind === 'title_card' ? 'left' : 'center',
        }}
      >
        {kind === 'title_card' ? (
          <LowerThird kicker={place ?? 'Explainer'} text={all} t={t} />
        ) : (
          <>
            {head}
            {kind === 'big_statement' && lines.length > 1 ? (
              <DrawnUnderline
                width={Math.min(820, 160 + (lines.at(-1)?.length ?? 10) * size * 0.45)}
                progress={drawOn(frame, 24, 16)}
              />
            ) : null}
          </>
        )}
      </div>
    </AbsoluteFill>
  );
}
