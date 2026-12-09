import {
  FPS,
  MUSIC_DEFAULTS,
  mascotOn,
  msToFrame,
  narrationTokens,
  type RenderInput,
  revealItems,
  type SceneTiming,
  type Storyboard,
  sceneDurationFrames,
  speechRanges,
  type Word,
} from '@autozenly/core';

const MAX_LINE_WORDS = 4;
const MAX_LINE_CHARS = 18;
const STAGGER_FRAMES = 6;

/** Greedy caption lines: at most 4 words or 18 characters, breaking after punctuation. */
export function captionLines(words: Word[]): Word[][] {
  const lines: Word[][] = [];
  let line: Word[] = [];
  let chars = 0;
  for (const w of words) {
    const add = (line.length ? 1 : 0) + w.text.length;
    if (line.length && (line.length >= MAX_LINE_WORDS || chars + add > MAX_LINE_CHARS)) {
      lines.push(line);
      line = [];
      chars = 0;
    }
    line.push(w);
    chars += (line.length > 1 ? 1 : 0) + w.text.length;
    if (/[.!?,;:]$/.test(w.text)) {
      lines.push(line);
      line = [];
      chars = 0;
    }
  }
  if (line.length) lines.push(line);
  return lines;
}

/** Index of the spoken word containing the cue; "powered" matches the word "AI-powered". */
function cueIndex(words: Word[], cue: string): number {
  const target = narrationTokens(cue)[0];
  if (!target) return -1;
  return words.findIndex((w) => narrationTokens(w.text).includes(target));
}

/**
 * Pure computation: storyboard + per-scene timing → frame-exact render instructions.
 * Scenes are laid end to end; each lasts its audio plus a 300 ms tail.
 */
export function compose(
  sb: Storyboard,
  timings: Map<string, SceneTiming>,
  opts: {
    /** The chosen background track; levels, fades and ducking are filled in here. */
    music?: { trackKey: string };
    images?: Map<string, string>;
    /** Credit lines for stock photos, by scene id. */
    credits?: Map<string, string>;
  } = {},
): RenderInput {
  const scenes: RenderInput['scenes'] = [];
  const captions: RenderInput['captions'] = [];
  const spoken: { from: number; to: number }[] = [];
  let cursor = 0;

  for (const scene of sb.scenes) {
    const timing = timings.get(scene.id);
    if (!timing) throw new Error(`missing timing for scene ${scene.id}`);
    const durationFrames = sceneDurationFrames(timing.durationMs);
    const sceneEnd = cursor + durationFrames;

    const overrides = new Map(
      sb.captionOverrides.filter((o) => o.sceneId === scene.id).map((o) => [o.wordIndex, o.text]),
    );
    const words = timing.words.map((w, i) => ({ ...w, text: overrides.get(i) ?? w.text }));
    for (const w of words) {
      spoken.push({ from: cursor + msToFrame(w.startMs), to: cursor + msToFrame(w.endMs) });
    }

    const items = revealItems(scene.visual);
    const cues = items.map((item, itemIndex) => {
      const idx = item.cue ? cueIndex(words, item.cue) : -1;
      const word = idx >= 0 ? words[idx] : undefined;
      let frame = word
        ? cursor + msToFrame(word.startMs)
        : cursor + STAGGER_FRAMES * (itemIndex + 1);
      // The first item shows right away, so a list never opens on an empty screen.
      if (itemIndex === 0) frame = Math.min(frame, cursor + STAGGER_FRAMES);
      return { itemIndex, frame: Math.min(frame, sceneEnd - 1) };
    });

    scenes.push({
      id: scene.id,
      fromFrame: cursor,
      durationFrames,
      audioKey: timing.audioKey,
      ...(opts.images?.get(scene.id) ? { imageKey: opts.images.get(scene.id) } : {}),
      ...(opts.images?.get(scene.id) && opts.credits?.get(scene.id)
        ? { imageCredit: opts.credits.get(scene.id) }
        : {}),
      visual: scene.visual,
      cues,
    });

    if (sb.settings.captions) {
      const emphasis = new Set(scene.emphasis.flatMap((e) => narrationTokens(e)));
      const lines = captionLines(words);
      lines.forEach((line, li) => {
        const first = line[0] as Word;
        const next = lines[li + 1]?.[0];
        captions.push({
          fromFrame: cursor + msToFrame(first.startMs),
          toFrame: next ? cursor + msToFrame(next.startMs) : sceneEnd,
          words: line.map((w) => ({
            text: w.text,
            frame: cursor + msToFrame(w.startMs),
            highlight: narrationTokens(w.text).some((t) => emphasis.has(t)),
          })),
        });
      });
    }

    cursor = sceneEnd;
  }

  return {
    fps: FPS,
    width: 1080,
    height: 1920,
    templateId: sb.settings.templateId,
    ...(mascotOn(sb.settings) ? { mascot: true } : {}),
    scenes,
    captions,
    ...(opts.music
      ? {
          music: { trackKey: opts.music.trackKey, ...MUSIC_DEFAULTS, speech: speechRanges(spoken) },
        }
      : {}),
    totalFrames: cursor,
  };
}
