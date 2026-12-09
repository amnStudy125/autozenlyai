import { AbsoluteFill } from 'remotion';
import { ART, type ArtName } from './art';
import { CartoonBackground, Illustration } from './Cartoon';

/** Every Flat Cartoon illustration once, for checking the art (Studio: "ArtSheet"). */
export function ArtSheet() {
  const names = Object.keys(ART) as ArtName[];
  return (
    <AbsoluteFill>
      <CartoonBackground index={0} durationFrames={90} />
      <AbsoluteFill
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 300px)',
          alignContent: 'center',
          justifyContent: 'center',
          gap: 20,
          padding: 40,
        }}
      >
        {names.map((n, i) => (
          <div
            key={n}
            style={{ textAlign: 'center', fontFamily: 'Inter', fontWeight: 800, fontSize: 30 }}
          >
            <Illustration name={n} size={260} delay={i * 2} />
            {n}
          </div>
        ))}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
