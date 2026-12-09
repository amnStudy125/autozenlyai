# Sound effects (scene changes and captions): credits and licence

| File         | Used for                         | Source                                  | Licence                         |
| ------------ | -------------------------------- | --------------------------------------- | ------------------------------- |
| `whoosh.wav` | push, slide and diagonal changes | Made in this repo by `src/sfx-synth.ts` | Our own work (no licence terms) |
| `swish.wav`  | wipe and blur changes            | Made in this repo by `src/sfx-synth.ts` | Our own work (no licence terms) |
| `pop.wav`    | zoom and iris changes            | Made in this repo by `src/sfx-synth.ts` | Our own work (no licence terms) |
| `tick.wav`   | key caption words                | Made in this repo by `src/sfx-synth.ts` | Our own work (no licence terms) |

None of these files came from a sound library. They are synthesised from seeded noise and sine
waves by our own code, the same way the built-in background music is made
(`packages/pipeline/src/music/synth.ts`), so they are free for commercial use with no attribution
and no third-party terms.

To rebuild them (the output is identical every time):

```sh
pnpm --filter @autozenly/remotion sfx
```

If a file from a sound library is ever added here, list it in this table with its exact source
page URL and licence (only free, commercial-use libraries: Mixkit free licence, Pixabay content
licence, or Kenney CC0), and keep a copy of the licence text next to it.
