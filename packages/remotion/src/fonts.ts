import caveat700 from '@fontsource/caveat/files/caveat-latin-700-normal.woff2';
import inter500 from '@fontsource/inter/files/inter-latin-500-normal.woff2';
import inter700 from '@fontsource/inter/files/inter-latin-700-normal.woff2';
import inter800 from '@fontsource/inter/files/inter-latin-800-normal.woff2';
import inter900 from '@fontsource/inter/files/inter-latin-900-normal.woff2';
import kalam400 from '@fontsource/kalam/files/kalam-latin-400-normal.woff2';
import kalam700 from '@fontsource/kalam/files/kalam-latin-700-normal.woff2';
import grotesk500 from '@fontsource/space-grotesk/files/space-grotesk-latin-500-normal.woff2';
import grotesk700 from '@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2';
import { cancelRender, continueRender, delayRender } from 'remotion';

/**
 * Fonts ship inside the bundle (Fontsource, all OFL), so renders look the same on every machine
 * and never fetch from Google. Rendering waits until every face has loaded.
 * Clean Light: Inter. Bold Dark: Space Grotesk + Inter. Chalkboard: Caveat + Kalam.
 */
const FACES: { family: string; weight: number; url: string }[] = [
  { family: 'Inter', weight: 500, url: inter500 },
  { family: 'Inter', weight: 700, url: inter700 },
  { family: 'Inter', weight: 800, url: inter800 },
  { family: 'Inter', weight: 900, url: inter900 },
  { family: 'Space Grotesk', weight: 500, url: grotesk500 },
  { family: 'Space Grotesk', weight: 700, url: grotesk700 },
  { family: 'Caveat', weight: 700, url: caveat700 },
  { family: 'Kalam', weight: 400, url: kalam400 },
  { family: 'Kalam', weight: 700, url: kalam700 },
];

let loaded = false;

export function loadFonts(): void {
  if (loaded || typeof document === 'undefined') return;
  loaded = true;
  const handle = delayRender('Loading bundled fonts');
  Promise.all(
    FACES.map(async ({ family, weight, url }) => {
      const face = new FontFace(family, `url(${url}) format('woff2')`, { weight: String(weight) });
      document.fonts.add(await face.load());
    }),
  )
    .then(() => continueRender(handle))
    .catch((err) => cancelRender(err));
}
