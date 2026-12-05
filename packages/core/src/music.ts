/** Background music: how loud it plays, and how it dips under the voice. */
export type MusicBed = {
  trackKey: string;
  /** Level while nobody speaks, in dB (0 = the track as mastered). */
  gainDb: number;
  /** Extra drop while the voice speaks, in dB (negative). */
  duckDb: number;
  fadeInFrames: number;
  fadeOutFrames: number;
  /** Frames where the voice speaks; the music ducks inside them. */
  speech: { from: number; to: number }[];
};

export const MUSIC_DEFAULTS = {
  gainDb: -10,
  duckDb: -8,
  fadeInFrames: 15,
  fadeOutFrames: 45,
} as const;

/** Frames the music takes to dip before speech starts, and to come back after it ends. */
export const DUCK_ATTACK_FRAMES = 6;
export const DUCK_RELEASE_FRAMES = 15;
/** Pauses shorter than this stay ducked, so the music doesn't pump between words and scenes. */
export const DUCK_MERGE_GAP_FRAMES = 20;

export function dbToGain(db: number): number {
  return 10 ** (db / 20);
}

/** Merges word spans into speech ranges, joining pauses shorter than the merge gap. */
export function speechRanges(
  spans: { from: number; to: number }[],
  mergeGap: number = DUCK_MERGE_GAP_FRAMES,
): { from: number; to: number }[] {
  const sorted = spans.filter((s) => s.to > s.from).sort((a, b) => a.from - b.from);
  const out: { from: number; to: number }[] = [];
  for (const s of sorted) {
    const last = out.at(-1);
    if (last && s.from - last.to < mergeGap) last.to = Math.max(last.to, s.to);
    else out.push({ ...s });
  }
  return out;
}

/** How far ducked the music is at a frame: 0 = full level, 1 = fully ducked. */
export function duckAmount(frame: number, speech: MusicBed['speech']): number {
  let amount = 0;
  for (const r of speech) {
    let a = 0;
    if (frame >= r.from && frame < r.to) a = 1;
    else if (frame < r.from) a = 1 - (r.from - frame) / DUCK_ATTACK_FRAMES;
    else a = 1 - (frame - r.to) / DUCK_RELEASE_FRAMES;
    if (a > amount) amount = a;
    if (amount >= 1) return 1;
  }
  return Math.max(0, amount);
}

/** Linear volume of the music at a frame of the video: level × fades × ducking. */
export function musicVolume(frame: number, bed: MusicBed, totalFrames: number): number {
  if (frame < 0 || frame >= totalFrames) return 0;
  const fadeIn = bed.fadeInFrames > 0 ? Math.min(1, frame / bed.fadeInFrames) : 1;
  const left = totalFrames - frame;
  const fadeOut = bed.fadeOutFrames > 0 ? Math.min(1, left / bed.fadeOutFrames) : 1;
  const db = bed.gainDb + bed.duckDb * duckAmount(frame, bed.speech);
  return dbToGain(db) * Math.max(0, fadeIn) * Math.max(0, fadeOut);
}

/** Overlap, in frames, where a track shorter than the video crossfades into its next play. */
export const MUSIC_CROSSFADE_FRAMES = 30;

/** Start frames of each play of a track that lasts `trackFrames`, enough to cover the video. */
export function musicPlays(trackFrames: number, totalFrames: number): number[] {
  if (!(trackFrames > 0) || trackFrames >= totalFrames) return [0];
  const step = Math.max(
    1,
    trackFrames - Math.min(MUSIC_CROSSFADE_FRAMES, Math.floor(trackFrames / 2)),
  );
  const starts: number[] = [];
  for (let s = 0; s < totalFrames; s += step) starts.push(s);
  return starts;
}

/**
 * Gain inside one play, at `frame` frames after it starts: equal-power fade in when it follows
 * another play, and fade out at its end when another play follows.
 */
export function crossfadeGain(
  frame: number,
  trackFrames: number,
  opts: { fadeIn: boolean; fadeOut: boolean },
): number {
  const x = Math.min(MUSIC_CROSSFADE_FRAMES, Math.floor(trackFrames / 2));
  if (x <= 0) return 1;
  let g = 1;
  if (opts.fadeIn && frame < x) g *= Math.sin(((frame / x) * Math.PI) / 2);
  const left = trackFrames - frame;
  if (opts.fadeOut && left < x) g *= Math.sin(((Math.max(0, left) / x) * Math.PI) / 2);
  return g;
}
