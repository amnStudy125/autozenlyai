import { mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FakeLLM, FakeTranscriber, FakeTTS, LocalStorage } from '@autozenly/adapters';
import type { Context, MusicLibrary, RenderInput } from '@autozenly/core';
import { afterEach, describe, expect, it } from 'vitest';
import { make } from '../src/make';
import { chooseMusic, MAX_MUSIC_BYTES, PROJECT_MUSIC_FILES, sniffAudio } from '../src/music/select';
import { builtinTrack, encodeWav, loopSeconds, SAMPLE_RATE, synthLoop } from '../src/music/synth';
import { DEFAULT_SETTINGS } from '../src/project';

const MOODS = ['calm', 'upbeat', 'inspiring', 'tech'] as const;
const silent = { info() {}, warn() {}, error() {} };
const loops = new Map<string, Float32Array>();
/** Each loop takes a moment to synthesise, so tests share one copy per mood. */
const loopOf = (mood: (typeof MOODS)[number]) => {
  if (!loops.has(mood)) loops.set(mood, synthLoop(mood));
  return loops.get(mood) as Float32Array;
};

/** A fake MP3: an ID3 tag followed by padding, enough for the format check. */
function fakeMp3(fill = 1): Uint8Array {
  const b = new Uint8Array(2048).fill(fill);
  b.set([0x49, 0x44, 0x33], 0);
  return b;
}

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function ctxFor(music?: MusicLibrary) {
  const dir = mkdtempSync(join(tmpdir(), 'az-music-'));
  dirs.push(dir);
  const storage = new LocalStorage(dir);
  const ctx: Context = {
    llm: new FakeLLM(),
    tts: new FakeTTS(),
    stt: new FakeTranscriber(),
    storage,
    ...(music ? { music } : {}),
    renderer: {
      cacheKey: 'r1',
      async render(_input, out) {
        await storage.put(out.videoKey, new Uint8Array([1]), 'video/mp4');
        return { videoKey: out.videoKey, bytes: 1, durationSec: 1 };
      },
    },
    repo: { projects: null, jobs: null, assets: null },
    log: silent,
    clock: { now: () => new Date() },
  };
  return { dir, ctx, storage };
}

function library(tracks: Record<string, Uint8Array>, opts: { fail?: boolean } = {}): MusicLibrary {
  return {
    id: 'test',
    async list(mood) {
      if (opts.fail) throw new Error('disk gone');
      return Object.keys(tracks)
        .filter((id) => id.startsWith(`${mood}/`))
        .map((id) => ({ id, mood, title: id, format: 'mp3' as const }));
    },
    async read(id) {
      return tracks[id] as Uint8Array;
    },
  };
}

describe('sniffAudio', () => {
  const pad = (head: number[], at = 0) => {
    const b = new Uint8Array(1024);
    b.set(head, at);
    return b;
  };
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

  it('recognises the formats we play', () => {
    expect(sniffAudio(fakeMp3())).toBe('mp3');
    expect(sniffAudio(pad([0xff, 0xfb, 0x90]))).toBe('mp3');
    expect(sniffAudio(builtinTrack('calm'))).toBe('wav');
    expect(sniffAudio(pad(ascii('OggS')))).toBe('ogg');
    expect(sniffAudio(pad(ascii('ftypM4A '), 4))).toBe('m4a');
  });

  it('rejects other files, raw AAC and tiny files', () => {
    expect(sniffAudio(pad(ascii('<html>')))).toBeNull();
    expect(sniffAudio(pad([0xff, 0xf1, 0x50]))).toBeNull(); // ADTS AAC
    expect(sniffAudio(new Uint8Array([0x49, 0x44, 0x33, 4, 0]))).toBeNull();
  });
});

describe('built-in tracks', () => {
  it('are identical every time they are made', () => {
    expect(Buffer.from(builtinTrack('tech')).equals(Buffer.from(builtinTrack('tech')))).toBe(true);
  });

  it('are valid 16-bit mono WAV files of whole seconds-long loops', () => {
    for (const mood of MOODS) {
      const wav = Buffer.from(encodeWav(loopOf(mood)));
      expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
      expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
      expect(wav.readUInt16LE(22)).toBe(1);
      expect(wav.readUInt32LE(24)).toBe(SAMPLE_RATE);
      expect(wav.readUInt16LE(34)).toBe(16);
      const seconds = wav.readUInt32LE(40) / 2 / SAMPLE_RATE;
      expect(seconds).toBeGreaterThan(15);
      expect(seconds).toBeLessThan(40);
    }
  });

  it('loop without a click: the jump from the last sample to the first is like any other step', () => {
    for (const mood of MOODS) {
      const s = loopOf(mood);
      let maxStep = 0;
      for (let i = 1; i < s.length; i++) {
        maxStep = Math.max(maxStep, Math.abs((s[i] as number) - (s[i - 1] as number)));
      }
      const seam = Math.abs((s[0] as number) - (s[s.length - 1] as number));
      expect(seam).toBeLessThanOrEqual(maxStep);
    }
  });

  it('are about equally loud and never clip', () => {
    const rms = MOODS.map((mood) => {
      const s = loopOf(mood);
      let sum = 0;
      let peak = 0;
      for (const v of s) {
        peak = Math.max(peak, Math.abs(v));
        sum += v * v;
      }
      expect(peak).toBeLessThan(1);
      return Math.sqrt(sum / s.length);
    });
    const db = rms.map((r) => 20 * Math.log10(r));
    expect(Math.max(...db) - Math.min(...db)).toBeLessThan(2);
  });

  it('encodeWav clamps out-of-range samples', () => {
    const wav = Buffer.from(encodeWav(new Float32Array([2, -2])));
    expect(wav.readInt16LE(44)).toBe(32767);
    expect(wav.readInt16LE(46)).toBe(-32767);
  });
});

describe('chooseMusic', () => {
  it('turns music off for the "none" mood', async () => {
    const { ctx } = ctxFor(library({ 'calm/a.mp3': fakeMp3() }));
    expect(await chooseMusic(ctx, 'sky', 'none', 30)).toBeNull();
  });

  it('uses the built-in track when there is no library, and makes it only once', async () => {
    const { ctx, storage } = ctxFor();
    const a = await chooseMusic(ctx, 'sky', 'upbeat', 30);
    expect(a?.trackKey).toMatch(/^audio\/music-builtin-upbeat-synth-v\d+-x2\.wav$/);
    expect(a?.source).toBe('built-in upbeat track');
    expect(sniffAudio((await storage.get(a?.trackKey as string)) as Uint8Array)).toBe('wav');
    let puts = 0;
    const put = storage.put.bind(storage);
    storage.put = async (...args) => {
      puts++;
      return put(...args);
    };
    await chooseMusic(ctx, 'sky', 'upbeat', 30);
    expect(puts).toBe(0);
  });

  it('makes the built-in track at least as long as the video', async () => {
    const { ctx, storage } = ctxFor();
    const choice = await chooseMusic(ctx, 'sky', 'calm', 61);
    const wav = Buffer.from((await storage.get(choice?.trackKey as string)) as Uint8Array);
    const seconds = wav.readUInt32LE(40) / 2 / SAMPLE_RATE;
    expect(seconds).toBeGreaterThanOrEqual(61);
    expect(seconds).toBeLessThan(61 + loopSeconds('calm'));
  });

  it('picks a library track of the mood, the same one every run for a project', async () => {
    const tracks = {
      'calm/a.mp3': fakeMp3(1),
      'calm/b.mp3': fakeMp3(2),
      'calm/c.mp3': fakeMp3(3),
      'tech/z.mp3': fakeMp3(4),
    };
    const { ctx } = ctxFor(library(tracks));
    const first = await chooseMusic(ctx, 'sky', 'calm', 30);
    expect(first?.source).toMatch(/^library calm\/[abc]\.mp3$/);
    expect(first?.trackKey).toMatch(/^audio\/music-[0-9a-f]{16}\.mp3$/);
    expect(await chooseMusic(ctx, 'sky', 'calm', 30)).toEqual(first);
    // Different projects spread across the shelf.
    const picks = new Set<string>();
    for (let i = 0; i < 30; i++)
      picks.add((await chooseMusic(ctx, `p${i}`, 'calm', 30))?.source ?? '');
    expect(picks.size).toBe(3);
  });

  it('falls back to the built-in track when the mood shelf is empty', async () => {
    const { ctx } = ctxFor(library({ 'tech/z.mp3': fakeMp3() }));
    expect((await chooseMusic(ctx, 'sky', 'calm', 30))?.source).toBe('built-in calm track');
  });

  it('warns and uses the built-in track when a library track is broken or the library fails', async () => {
    const broken = ctxFor(
      library({ 'calm/a.mp3': new TextEncoder().encode('<html>'.repeat(200)) }),
    );
    const a = await chooseMusic(broken.ctx, 'sky', 'calm', 30);
    expect(a?.source).toBe('built-in calm track');
    expect(a?.warnings[0]).toMatch(/skipped library track calm\/a\.mp3/);

    const failing = ctxFor(library({}, { fail: true }));
    const b = await chooseMusic(failing.ctx, 'sky', 'calm', 30);
    expect(b?.source).toBe('built-in calm track');
    expect(b?.warnings[0]).toMatch(/couldn't read the music library \(disk gone\)/);
  });

  it('prefers music.* in the project folder over the library', async () => {
    const { ctx, dir } = ctxFor(library({ 'calm/a.mp3': fakeMp3(1) }));
    writeFileSync(join(dir, 'music.mp3'), fakeMp3(9));
    const choice = await chooseMusic(ctx, 'sky', 'calm', 30);
    expect(choice?.source).toBe('music.mp3');
    expect(PROJECT_MUSIC_FILES).toContain('music.wav');
  });

  it('skips files that fail the renderer decode check and removes their stored copy', async () => {
    const { ctx, dir, storage } = ctxFor(library({ 'calm/a.mp3': fakeMp3(1) }));
    writeFileSync(join(dir, 'music.mp3'), fakeMp3(9));
    const checked: string[] = [];
    ctx.renderer.checkAudio = async (key) => {
      checked.push(key);
      return { ok: false, reason: 'Invalid data found when processing input' };
    };
    const choice = await chooseMusic(ctx, 'sky', 'calm', 30);
    expect(choice?.source).toBe('built-in calm track');
    expect(choice?.warnings).toEqual([
      "skipped music.mp3: it doesn't play (Invalid data found when processing input)",
      "skipped library track calm/a.mp3: it doesn't play (Invalid data found when processing input)",
    ]);
    expect(checked).toHaveLength(2);
    for (const key of checked) expect(await storage.exists(key)).toBe(false);
  });

  it('uses a file that passes the decode check', async () => {
    const { ctx, dir } = ctxFor();
    writeFileSync(join(dir, 'music.mp3'), fakeMp3(9));
    ctx.renderer.checkAudio = async () => ({ ok: true });
    expect((await chooseMusic(ctx, 'sky', 'calm', 30))?.source).toBe('music.mp3');
  });

  it('skips files over the size limit without reading them', async () => {
    const huge = MAX_MUSIC_BYTES + 1;
    const lib = library({ 'calm/big.mp3': fakeMp3() });
    const list = lib.list.bind(lib);
    lib.list = async (mood) => (await list(mood)).map((t) => ({ ...t, bytes: huge }));
    lib.read = async () => {
      throw new Error('should not read a huge track');
    };
    const { ctx, dir } = ctxFor(lib);
    // A sparse file: reported as over 100 MB without using the disk space.
    writeFileSync(join(dir, 'music.wav'), '');
    truncateSync(join(dir, 'music.wav'), huge);
    const choice = await chooseMusic(ctx, 'sky', 'calm', 30);
    expect(choice?.source).toBe('built-in calm track');
    expect(choice?.warnings).toEqual([
      "skipped music.wav: it's over 100 MB",
      "skipped library track calm/big.mp3: it's over 100 MB",
    ]);
  });

  it('skips a broken project file with a warning', async () => {
    const { ctx, dir } = ctxFor();
    writeFileSync(join(dir, 'music.mp3'), 'not audio'.repeat(100));
    const choice = await chooseMusic(ctx, 'sky', 'calm', 30);
    expect(choice?.source).toBe('built-in calm track');
    expect(choice?.warnings).toEqual(["skipped music.mp3: it isn't an MP3, M4A, WAV or OGG file"]);
  });
});

describe('make with music', () => {
  function project(dir: string, musicMood: string) {
    writeFileSync(
      join(dir, 'input.json'),
      JSON.stringify({
        mode: 'topic',
        topic: 'Why is the sky blue?',
        settings: { ...DEFAULT_SETTINGS, lengthSec: 30, musicMood },
        createdAt: '2026-11-19T00:00:00Z',
      }),
    );
  }
  const readInput = async (ctx: Context) =>
    JSON.parse(
      new TextDecoder().decode((await ctx.storage.get('render-input.json')) as Uint8Array),
    ) as RenderInput;

  it('adds the track, levels and speech ranges to the render input', async () => {
    const { ctx, dir } = ctxFor();
    project(dir, 'inspiring');
    const lines: string[] = [];
    await make(ctx, { slug: 'sky', onProgress: (_s, m) => lines.push(m) });
    const ri = await readInput(ctx);
    expect(lines).toContain('music: built-in inspiring track');
    expect(ri.music?.trackKey).toMatch(/music-builtin-inspiring/);
    expect(ri.music?.gainDb).toBeLessThan(0);
    expect(ri.music?.duckDb).toBeLessThan(0);
    const speech = ri.music?.speech ?? [];
    expect(speech.length).toBeGreaterThan(0);
    for (const [i, r] of speech.entries()) {
      expect(r.to).toBeGreaterThan(r.from);
      expect(r.to).toBeLessThanOrEqual(ri.totalFrames);
      if (i > 0) expect(r.from).toBeGreaterThan((speech[i - 1] as { to: number }).to);
    }
  });

  it('leaves music out when the mood is "none"', async () => {
    const { ctx, dir } = ctxFor();
    project(dir, 'none');
    const lines: string[] = [];
    await make(ctx, { slug: 'sky', onProgress: (_s, m) => lines.push(m) });
    expect((await readInput(ctx)).music).toBeUndefined();
    expect(lines).toContain('music: off');
  });
});
