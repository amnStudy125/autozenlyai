// Writes the transition sound effects to sfx/*.wav: pnpm --filter @autozenly/remotion sfx
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { synthSfx, wavBytes } from '../src/sfx-synth';
import { SFX_FILES, type SfxName } from '../src/transitions';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const name of Object.keys(SFX_FILES) as SfxName[]) {
  const file = join(root, SFX_FILES[name]);
  writeFileSync(file, wavBytes(synthSfx(name)));
  console.log(`wrote ${SFX_FILES[name]}`);
}
