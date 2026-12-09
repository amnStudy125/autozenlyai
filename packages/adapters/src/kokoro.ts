import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import type { Transcriber, TTS, TTSResult, VoiceRef, Word } from '@autozenly/core';
import { StepError } from '@autozenly/core';

export type KokoroLanguage = 'en' | 'hi' | 'hinglish';

/** Kokoro's pipeline code and default voice for each video language. */
export const KOKORO_VOICES: Record<KokoroLanguage, { lang: string; voice: string }> = {
  en: { lang: 'a', voice: 'af_heart' },
  hi: { lang: 'h', voice: 'hf_alpha' },
  hinglish: { lang: 'h', voice: 'hf_alpha' },
};

const SERVER = join(dirname(fileURLToPath(import.meta.url)), '..', 'python', 'kokoro_server.py');

/** First start loads the model (and downloads it once), so it gets longer than a request. */
const START_TIMEOUT_MS = 180_000;

type Reply = {
  id?: number;
  ok?: boolean;
  ready?: boolean;
  error?: string;
  samples?: number;
  rate?: number;
};

export function kokoroSetupError(detail: string): StepError {
  return new StepError(
    'KOKORO_NOT_SET_UP',
    `The free voice (Kokoro) isn't set up: ${detail}. Set KOKORO_PYTHON in .env to the Python of a venv with kokoro installed (see scripts/voice-trial/make_samples.py), or set AUTOZENLY_VOICE_PROVIDER=elevenlabs.`,
    false,
  );
}

/**
 * Free voice: Kokoro-82M (Apache 2.0) running locally in Python. One server process stays up for
 * a run, so the model loads once; requests go one at a time. The process holds no event-loop
 * reference while idle, so it never keeps a finished run from exiting.
 */
export class KokoroTTS implements TTS {
  readonly providerId = 'kokoro';
  private child: ChildProcess | null = null;
  private ready: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private nextId = 1;
  private readonly waiting = new Map<number, (r: Reply) => void>();

  constructor(private readonly opts: { python?: string; script?: string }) {}

  synthesize(
    text: string,
    _voice: VoiceRef,
    opts: { model: string; speed: number; language?: KokoroLanguage; signal?: AbortSignal },
  ): Promise<TTSResult> {
    const run = this.queue.then(() => this.request(text, opts));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async request(
    text: string,
    opts: { speed: number; language?: KokoroLanguage; signal?: AbortSignal },
  ): Promise<TTSResult> {
    const { lang, voice } = KOKORO_VOICES[opts.language ?? 'en'];
    const dir = await mkdtemp(join(tmpdir(), 'kokoro-'));
    const out = join(dir, 'voice.wav');
    try {
      await this.start();
      const child = this.child as ChildProcess;
      const id = this.nextId++;
      this.ref(true);
      const reply = await new Promise<Reply>((resolve, reject) => {
        const onAbort = () => {
          this.waiting.delete(id);
          this.stop();
          reject(opts.signal?.reason ?? new Error('aborted'));
        };
        if (opts.signal?.aborted) return onAbort();
        opts.signal?.addEventListener('abort', onAbort, { once: true });
        this.waiting.set(id, (r) => {
          opts.signal?.removeEventListener('abort', onAbort);
          resolve(r);
        });
        child.stdin?.write(
          `${JSON.stringify({ id, text, lang, voice, speed: opts.speed, out })}\n`,
        );
      }).finally(() => this.ref(false));
      if (!reply.ok) {
        throw new StepError(
          'KOKORO_FAILED',
          `Kokoro couldn't make the voice: ${reply.error}`,
          false,
        );
      }
      const audio = new Uint8Array(await readFile(out));
      const durationMs = Math.round(((reply.samples ?? 0) / (reply.rate ?? 24_000)) * 1000);
      return { audio, format: 'wav', durationMs };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  private start(): Promise<void> {
    if (this.ready) return this.ready;
    const python = this.opts.python;
    if (!python) return Promise.reject(kokoroSetupError('KOKORO_PYTHON is not set'));
    if (!existsSync(python)) {
      return Promise.reject(kokoroSetupError(`there is no Python at ${python}`));
    }
    this.ready = new Promise<void>((resolve, reject) => {
      const child = spawn(python, [this.opts.script ?? SERVER], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, PYTHONUNBUFFERED: '1' },
      });
      this.child = child;
      let stderr = '';
      child.stderr?.on('data', (d: Buffer) => {
        stderr = (stderr + d.toString()).slice(-2000);
      });
      const timer = setTimeout(() => {
        this.stop();
        reject(kokoroSetupError('the voice model took too long to load'));
      }, START_TIMEOUT_MS);
      createInterface({ input: child.stdout as NodeJS.ReadableStream }).on('line', (line) => {
        let msg: Reply;
        try {
          msg = JSON.parse(line) as Reply;
        } catch {
          return;
        }
        if (msg.ready !== undefined) {
          clearTimeout(timer);
          if (msg.ready) resolve();
          else reject(kokoroSetupError(msg.error ?? 'the voice server did not start'));
          return;
        }
        const done = msg.id === undefined ? undefined : this.waiting.get(msg.id);
        if (done && msg.id !== undefined) {
          this.waiting.delete(msg.id);
          done(msg);
        }
      });
      child.on('error', (err) => {
        clearTimeout(timer);
        reject(kokoroSetupError(err.message));
      });
      child.on('exit', (code) => {
        clearTimeout(timer);
        const last = stderr.trim().split('\n').at(-1) ?? '';
        for (const [id, done] of this.waiting) {
          this.waiting.delete(id);
          done({ ok: false, error: `the voice server stopped (exit ${code}) ${last}`.trim() });
        }
        reject(kokoroSetupError(`the voice server stopped (exit ${code}) ${last}`.trim()));
        this.child = null;
        this.ready = null;
      });
      this.ref(true);
    });
    return this.ready.finally(() => this.ref(false));
  }

  /** While a request is out the process keeps the run alive; while idle it doesn't. */
  private ref(on: boolean) {
    const c = this.child;
    if (!c) return;
    for (const s of [c.stdin, c.stdout, c.stderr] as unknown as {
      ref?(): void;
      unref?(): void;
    }[]) {
      if (on) s?.ref?.();
      else s?.unref?.();
    }
    if (on) c.ref();
    else c.unref();
  }

  /** Stops the voice server; the next request starts a new one. */
  stop() {
    this.child?.kill();
    this.child = null;
    this.ready = null;
  }
}

/**
 * Stands in for a transcriber when there is none (no Deepgram key): the timing step sees this
 * id and estimates word timings from the text, for free.
 */
export class EstimateTranscriber implements Transcriber {
  readonly modelId = 'estimate';

  async wordTimestamps(): Promise<Word[]> {
    throw new StepError('NO_TRANSCRIBER', 'no transcriber: timings are estimated', false);
  }
}
