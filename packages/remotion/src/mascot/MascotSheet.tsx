import { AbsoluteFill } from 'remotion';
import { CartoonBackground } from '../cartoon/Cartoon';
import { Mascot } from './Mascot';
import { MOODS } from './mood';

/** Zeni in every expression, talking, for checking the drawing (Studio: "MascotSheet"). */
export function MascotSheet() {
  // A word every 8 frames, so the mouths move.
  const words = Array.from({ length: 30 }, (_, i) => i * 8);
  return (
    <AbsoluteFill>
      <CartoonBackground index={0} durationFrames={90} />
      <AbsoluteFill
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 420px)',
          alignContent: 'center',
          justifyContent: 'center',
          gap: 40,
          padding: 40,
        }}
      >
        {MOODS.map((m, i) => (
          <div
            key={m}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              fontFamily: 'Inter',
              fontWeight: 800,
              fontSize: 34,
              color: '#1E2A3A',
            }}
          >
            <Mascot mood={m} size={300} wordFrames={words} seed={i} delay={0} />
            {m}
          </div>
        ))}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
