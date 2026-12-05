import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { AbsoluteFill } from 'remotion';
import { SAFE } from '../templates';

/**
 * The content area of a scene: inside the safe zone and above the captions, centered. If the
 * content is taller or wider than the area (long labels, a full list, a wide font), it is scaled
 * down to fit instead of running into the captions or off screen.
 */
export function SceneFrame({
  children,
  bottom = 660,
  side = SAFE.side,
  align = 'stretch',
  style,
}: {
  children: ReactNode;
  bottom?: number;
  side?: number;
  align?: CSSProperties['alignItems'];
  style?: CSSProperties;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const measure = () => {
      const o = outer.current;
      const i = inner.current;
      if (!o || !i?.offsetHeight || !i.offsetWidth) return;
      const next = Math.min(1, o.clientHeight / i.offsetHeight, o.clientWidth / i.scrollWidth);
      setScale((prev) => (Math.abs(prev - next) > 0.002 ? next : prev));
    };
    measure();
    // Re-measure when the size changes, e.g. once the bundled fonts finish loading.
    const observer = new ResizeObserver(measure);
    if (inner.current) observer.observe(inner.current);
    return () => observer.disconnect();
  }, []);
  return (
    <AbsoluteFill style={{ padding: `${SAFE.top}px ${side}px ${bottom}px` }}>
      <div
        ref={outer}
        style={{
          flex: '1 1 auto',
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        <div
          ref={inner}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: align,
            flex: '0 0 auto',
            transform: scale < 1 ? `scale(${scale})` : undefined,
            transformOrigin: 'center center',
            ...style,
          }}
        >
          {children}
        </div>
      </div>
    </AbsoluteFill>
  );
}
