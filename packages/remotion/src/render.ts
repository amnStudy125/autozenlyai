import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Renderer, RenderInput, RenderResult } from '@autozenly/core';
import { StepError } from '@autozenly/core';
import { bundle } from '@remotion/bundler';
import {
  ensureBrowser,
  RenderInternals,
  renderMedia,
  renderStill,
  selectComposition,
} from '@remotion/renderer';
import { SFX_FILES } from './transitions';

const SRC_DIR = dirname(fileURLToPath(import.meta.url));
const ENTRY = join(SRC_DIR, 'entry.ts');
/** The package folder, which holds the transition sound effects under sfx/. */
const PACKAGE_DIR = join(SRC_DIR, '..');

/** Hash of the template and scene component sources, so editing them invalidates old renders. */
function sourceHash(): string {
  const h = createHash('sha256');
  const files = readdirSync(SRC_DIR, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(tsx?|css|json)$/.test(f))
    .sort();
  for (const f of files) {
    h.update(f);
    h.update(readFileSync(join(SRC_DIR, f)));
  }
  return h.digest('hex').slice(0, 16);
}

const AUDIO_CHECK_TIMEOUT_MS = 60_000;

/** The last ffmpeg error line, without its "[mp3 @ 0x…]" prefix, kept short for a warning. */
export function firstError(stderr: string): string {
  const lines = stderr
    .split('\n')
    .map((l) => l.replace(/^(\[[^\]]*\]\s*)+/, '').trim())
    .filter(Boolean);
  const line = lines.find((l) => /invalid data/i.test(l)) ?? lines[0] ?? 'unknown error';
  return line.length > 120 ? `${line.slice(0, 117)}...` : line;
}

let bundlePromise: Promise<string> | null = null;

/** Bundles the Remotion project once per process. */
function getBundle(): Promise<string> {
  bundlePromise ??= bundle({ entryPoint: ENTRY });
  return bundlePromise;
}

export type LocalRendererOptions = {
  /** Absolute path of the project folder that storage keys resolve against. */
  projectRoot: string;
  concurrency?: number;
  /** Chrome / headless-shell binary; Remotion downloads its own when unset. */
  browserExecutable?: string | null;
};

/** Phase 1 renderer: Remotion in-process, files on local disk. */
export class LocalRenderer implements Renderer {
  readonly cacheKey: string;

  constructor(private readonly opts: LocalRendererOptions) {
    this.cacheKey = sourceHash();
  }

  async checkAudio(key: string): Promise<{ ok: true } | { ok: false; reason: string }> {
    try {
      // A full decode: a file ffmpeg can't open fails here, not mid-render. No -xerror, since
      // that also rejects real tracks with zero padding or a small glitch, which render fine.
      const r = await RenderInternals.callFf({
        bin: 'ffmpeg',
        args: ['-v', 'error', '-i', join(this.opts.projectRoot, key), '-f', 'null', '-'],
        indent: false,
        logLevel: 'error',
        binariesDirectory: null,
        cancelSignal: undefined,
        options: { reject: false, timeout: AUDIO_CHECK_TIMEOUT_MS },
      });
      if (r.exitCode === 0 && !r.timedOut) return { ok: true };
      return { ok: false, reason: r.timedOut ? 'checking it took too long' : firstError(r.stderr) };
    } catch (err) {
      return { ok: false, reason: firstError((err as Error).message) };
    }
  }

  async render(
    input: RenderInput,
    out: { videoKey: string; thumbKey: string },
    onProgress: (p: number) => void,
  ): Promise<RenderResult> {
    const browserExecutable = this.opts.browserExecutable ?? null;
    try {
      // Downloads Chrome on first use; fail with a clear message instead of a stack trace.
      await ensureBrowser({ browserExecutable, logLevel: 'error' });
    } catch (err) {
      throw new StepError(
        'BROWSER_UNAVAILABLE',
        `Couldn't get Chrome for rendering (${(err as Error).message.split('\n')[0]}). Check your internet connection, or set REMOTION_BROWSER_EXECUTABLE to an installed Chrome.`,
        true,
      );
    }
    const serveUrl = await getBundle();

    // Audio, music and pictures are served from the bundle's public/ folder, under a per-project directory.
    const assetBase = `assets/${createHash('sha1').update(this.opts.projectRoot).digest('hex').slice(0, 12)}`;
    const keys = [...input.scenes.flatMap((s) => [s.audioKey, s.imageKey]), input.music?.trackKey];
    for (const key of new Set(keys.filter((k): k is string => Boolean(k)))) {
      const dest = join(serveUrl, 'public', assetBase, key);
      await mkdir(dirname(dest), { recursive: true });
      await copyFile(join(this.opts.projectRoot, key), dest);
    }

    // The transition sound effects, at the paths the composition plays them from.
    for (const file of Object.values(SFX_FILES)) {
      const dest = join(serveUrl, 'public', file);
      await mkdir(dirname(dest), { recursive: true });
      await copyFile(join(PACKAGE_DIR, file), dest);
    }

    const inputProps = { ...input, assetBase };
    const composition = await selectComposition({
      serveUrl,
      id: 'Explainer',
      inputProps,
      browserExecutable,
      logLevel: 'error',
    });
    const videoPath = join(this.opts.projectRoot, out.videoKey);
    const thumbPath = join(this.opts.projectRoot, out.thumbKey);
    await mkdir(dirname(videoPath), { recursive: true });

    const attempt = (concurrency: number | null) =>
      renderMedia({
        serveUrl,
        composition,
        inputProps,
        codec: 'h264',
        crf: 20,
        pixelFormat: 'yuv420p', // limited range: what Instagram and most players expect
        colorSpace: 'bt709',
        audioCodec: 'aac',
        audioBitrate: '192k',
        outputLocation: videoPath,
        concurrency,
        browserExecutable,
        logLevel: 'error',
        onProgress: ({ progress }) => onProgress(progress),
      });

    try {
      await attempt(this.opts.concurrency ?? null);
    } catch (err) {
      // One retry with lower concurrency (memory pressure is the usual cause).
      try {
        await attempt(1);
      } catch (err2) {
        throw new StepError(
          'RENDER_FAILED',
          `${(err2 as Error).message} (first error: ${(err as Error).message})`,
          false,
        );
      }
    }

    // Thumbnail: frame 15 of the hook scene.
    // A failed thumbnail doesn't throw away a finished video.
    const hookStart = input.scenes[0]?.fromFrame ?? 0;
    let thumbOk = true;
    try {
      await renderStill({
        serveUrl,
        composition,
        inputProps,
        frame: Math.min(hookStart + 15, Math.max(0, input.totalFrames - 1)),
        output: thumbPath,
        imageFormat: 'jpeg',
        jpegQuality: 85,
        browserExecutable,
        logLevel: 'error',
      });
    } catch {
      thumbOk = false;
    }

    const { size } = await stat(videoPath);
    return {
      videoKey: out.videoKey,
      ...(thumbOk ? { thumbKey: out.thumbKey } : {}),
      bytes: size,
      durationSec: input.totalFrames / input.fps,
    };
  }
}
