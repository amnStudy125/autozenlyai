import {
  type AudioFormat,
  bytesHash,
  type Context,
  contentHash,
  type Settings,
} from '@autozenly/core';
import { builtinTrack, loopSeconds, SYNTH_VERSION, type SynthMood } from './synth';

/** A track dropped into the project folder under one of these names always wins. */
export const PROJECT_MUSIC_FILES = ['music.mp3', 'music.m4a', 'music.wav', 'music.ogg'] as const;

const MIME: Record<AudioFormat, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
};

/** Anything smaller can't be a usable track. */
const MIN_BYTES = 512;
/** Larger files are skipped unread: a 3-minute WAV is about 30 MB, an MP3 a few MB. */
export const MAX_MUSIC_BYTES = 100 * 1024 * 1024;
const TOO_BIG = `it's over ${MAX_MUSIC_BYTES / 1024 / 1024} MB`;

/** Identifies an audio file from its first bytes; null when it isn't a format we play. */
export function sniffAudio(b: Uint8Array): AudioFormat | null {
  if (b.length < MIN_BYTES) return null;
  const ascii = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE') return 'wav';
  if (ascii(0, 4) === 'OggS') return 'ogg';
  if (ascii(4, 4) === 'ftyp') return 'm4a';
  if (ascii(0, 3) === 'ID3') return 'mp3';
  // MPEG audio frame sync; layer bits 00 would be AAC (ADTS), which needs another container.
  const b0 = b[0] as number;
  const b1 = b[1] as number;
  if (b0 === 0xff && (b1 & 0xe0) === 0xe0 && (b1 & 0x06) !== 0) return 'mp3';
  return null;
}

export type MusicChoice = {
  trackKey: string;
  /** Where the track came from, for the progress line. */
  source: string;
  warnings: string[];
};

/**
 * Picks the background track: music.* in the project folder, then a track of the chosen mood from
 * the music library (the same project always gets the same one), then the built-in track for the
 * mood, repeated to cover the video. Returns null when the mood is "none".
 */
export async function chooseMusic(
  ctx: Context,
  slug: string,
  mood: Settings['musicMood'],
  /** Length of the video; the built-in track is made at least this long. */
  videoSeconds: number,
): Promise<MusicChoice | null> {
  if (mood === 'none') return null;
  const warnings: string[] = [];

  for (const file of PROJECT_MUSIC_FILES) {
    const size = ctx.storage.size ? await ctx.storage.size(file) : undefined;
    if (size === null) continue;
    if (size !== undefined && size > MAX_MUSIC_BYTES) {
      warnings.push(`skipped ${file}: ${TOO_BIG}`);
      continue;
    }
    const bytes = await ctx.storage.get(file);
    if (!bytes) continue;
    const kept = await accept(ctx, bytes);
    if ('key' in kept) return { trackKey: kept.key, source: file, warnings };
    warnings.push(`skipped ${file}: ${kept.problem}`);
  }

  if (ctx.music) {
    try {
      const tracks = (await ctx.music.list(mood)).sort((a, b) => a.id.localeCompare(b.id));
      if (tracks.length) {
        const pick = Number.parseInt(contentHash({ slug, mood }).slice(0, 8), 16) % tracks.length;
        const track = tracks[pick] as (typeof tracks)[number];
        const kept =
          track.bytes !== undefined && track.bytes > MAX_MUSIC_BYTES
            ? { problem: TOO_BIG }
            : await accept(ctx, await ctx.music.read(track.id));
        if ('key' in kept) return { trackKey: kept.key, source: `library ${track.id}`, warnings };
        warnings.push(`skipped library track ${track.id}: ${kept.problem}`);
      }
    } catch (err) {
      warnings.push(
        `couldn't read the music library (${(err as Error).message}); using the built-in track`,
      );
    }
  }

  const synthMood = mood as SynthMood;
  const repeats = Math.max(1, Math.ceil(videoSeconds / loopSeconds(synthMood)));
  const trackKey = `audio/music-builtin-${mood}-${SYNTH_VERSION}-x${repeats}.wav`;
  if (!(await ctx.storage.exists(trackKey))) {
    await ctx.storage.put(trackKey, builtinTrack(synthMood, repeats), MIME.wav);
  }
  return { trackKey, source: `built-in ${mood} track`, warnings };
}

/**
 * Stores a track under its content hash once it passes the format check and, when the renderer
 * can, a full decode, so a file that is broken past its header never reaches the render.
 */
async function accept(
  ctx: Context,
  bytes: Uint8Array,
): Promise<{ key: string } | { problem: string }> {
  if (bytes.length > MAX_MUSIC_BYTES) return { problem: TOO_BIG };
  const format = sniffAudio(bytes);
  if (!format) return { problem: "it isn't an MP3, M4A, WAV or OGG file" };
  const key = `audio/music-${bytesHash(bytes)}.${format}`;
  const existed = await ctx.storage.exists(key);
  if (!existed) await ctx.storage.put(key, bytes, MIME[format]);
  const check = ctx.renderer.checkAudio
    ? await ctx.renderer.checkAudio(key)
    : { ok: true as const };
  if (check.ok) return { key };
  if (!existed) await ctx.storage.delete(key);
  return { problem: `it doesn't play (${check.reason})` };
}
