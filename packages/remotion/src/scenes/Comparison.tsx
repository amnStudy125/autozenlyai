import type { Item } from '@autozenly/core';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Icon } from '../icons';
import { enter } from '../motion';
import { SAFE, type Template } from '../templates';
import { keyed, revealAt } from './reveal';
import { SceneFrame } from './SceneFrame';
import { clampLines } from './Text';
import type { SceneData, SceneProps } from './types';

const BADGE = 84;
const GAP = 28;

/** A column title: wraps onto up to two lines and gets smaller for longer titles. */
function Title({
  text,
  color,
  ink,
  t,
  at,
}: {
  text?: string;
  color: string;
  ink: string;
  t: Template;
  at: number;
}) {
  const frame = useCurrentFrame();
  if (!text?.trim()) return <div style={{ flex: '1 1 0' }} />;
  const long = text.trim().length > 16;
  return (
    <div style={{ flex: '1 1 0', minWidth: 0, display: 'flex', justifyContent: 'center' }}>
      <div
        style={{
          padding: long ? '14px 24px' : '14px 32px',
          borderRadius: 28,
          background: color,
          color: ink,
          fontFamily: t.fontBody,
          fontWeight: 800,
          fontSize: long ? 36 : 42,
          lineHeight: 1.15,
          textAlign: 'center',
          maxWidth: '100%',
          ...enter(frame, at),
        }}
      >
        {/* Clamp an inner span, so the padding never shows a sliver of a hidden third line. */}
        <span style={clampLines(2)}>{text.trim()}</span>
      </div>
    </div>
  );
}

function Column({
  items,
  offset,
  scene,
  t,
  strong,
}: {
  items: Item[];
  offset: number;
  scene: SceneData;
  t: Template;
  strong: boolean;
}) {
  const frame = useCurrentFrame();
  const color = strong ? t.accent : t.muted;
  return (
    <div style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
      {keyed(items, `col-${offset}`).map(({ item, i, key }) => (
        <div
          key={key}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 16,
            padding: '32px 20px',
            background: t.card,
            border: `3px ${t.borderStyle} ${strong ? t.accent : t.cardBorder}`,
            borderRadius: t.radius,
            ...enter(frame, revealAt(scene, offset + i)),
          }}
        >
          {item.icon ? <Icon name={item.icon} size={72} color={color} /> : null}
          <div
            style={{
              fontFamily: t.fontBody,
              fontWeight: 700,
              fontSize: 44,
              lineHeight: 1.15,
              color: t.fg,
              ...clampLines(3),
            }}
          >
            {item.label}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Two columns side by side under a title row: left title, a "vs" badge, right title (the text
 * lines, when given). The left column appears first, then the badge and the right column, which
 * carries the accent.
 */
export function Comparison({ scene, t }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const left = (scene.visual.left ?? []).slice(0, 3);
  const right = (scene.visual.right ?? []).slice(0, 3);
  const [leftTitle, rightTitle] = scene.visual.text ?? [];
  const rightAt = revealAt(scene, left.length);
  const pop = spring({ frame: frame - rightAt + 4, fps, config: { damping: 12 } });
  return (
    <SceneFrame side={SAFE.side - 20}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
        <Title text={leftTitle} color={t.muted} ink={t.onMuted} t={t} at={revealAt(scene, 0) - 3} />
        <div
          style={{
            flex: '0 0 auto',
            width: BADGE,
            height: BADGE,
            borderRadius: BADGE / 2,
            background: t.fg,
            color: t.bg,
            fontFamily: t.fontDisplay,
            fontWeight: 900,
            fontSize: 34,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transform: `scale(${pop})`,
          }}
        >
          VS
        </div>
        <Title text={rightTitle} color={t.accent} ink={t.onAccent} t={t} at={rightAt - 3} />
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: GAP }}>
        <Column items={left} offset={0} scene={scene} t={t} strong={false} />
        <Column items={right} offset={left.length} scene={scene} t={t} strong />
      </div>
    </SceneFrame>
  );
}
