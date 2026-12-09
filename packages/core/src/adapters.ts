import type { ZodType } from 'zod';
import type { CharTiming, RenderInput, Word } from './timing';

/**
 * Every external boundary is an interface. Phase 1 plugs in local implementations;
 * production swaps in cloud ones without touching the pipeline.
 */

export type Prompt = {
  system: string;
  user: string;
  examples?: { user: string; output: string }[];
};

export interface LLM {
  readonly modelId: string;
  generateJSON<T>(
    prompt: Prompt,
    schema: ZodType<T>,
    opts?: { model?: string; temperature?: number; signal?: AbortSignal },
  ): Promise<T>;
}

export type VoiceRef = { id: string };

export interface TTS {
  /** Which provider made the audio, so switching providers makes new audio. Unset = ElevenLabs. */
  readonly providerId?: string;
  synthesize(
    text: string,
    voice: VoiceRef,
    opts: {
      model: string;
      speed: number;
      /** The video's language; providers that pick their own voice per language use it. */
      language?: 'en' | 'hi' | 'hinglish';
      signal?: AbortSignal;
    },
  ): Promise<TTSResult>;
  /**
   * Characters used and allowed in the current billing period, or null when the provider or key
   * can't say. Used to warn before a run spends the last credits.
   */
  credits?(signal?: AbortSignal): Promise<TTSCredits | null>;
}

export type TTSCredits = { used: number; limit: number; resetsAt?: string };

export type TTSResult = {
  audio: Uint8Array;
  format: 'mp3' | 'wav';
  durationMs: number;
  charTimings?: CharTiming[];
};

export interface Transcriber {
  /** Identifies the model, so a model change invalidates cached timings. */
  readonly modelId: string;
  wordTimestamps(
    audio: Uint8Array,
    opts: { language: 'en'; signal?: AbortSignal },
  ): Promise<Word[]>;
}

/** Who took a stock photo, kept with the project (and shown small on the photo). */
export type PhotoCredit = {
  source: string;
  photographer: string;
  photographerUrl?: string;
  /** The photo's page on the stock site. */
  url: string;
};

export type ImageResult = {
  image: Uint8Array;
  format: 'png' | 'jpg' | 'webp';
  /** Set by stock-photo sources. */
  credit?: PhotoCredit;
};

/** Makes one background picture for a scene (an image model, or later a stock-photo search). */
export interface ImageGen {
  /** Identifies the source and model, so switching providers makes new images. */
  readonly modelId: string;
  /**
   * "stock": a photo search, given short keywords instead of a full picture description.
   * Unset: an image model.
   */
  readonly kind?: 'stock';
  generate(
    prompt: string,
    opts: { aspectRatio: '9:16'; idempotencyKey?: string; signal?: AbortSignal },
  ): Promise<ImageResult>;
}

export type AudioFormat = 'mp3' | 'm4a' | 'wav' | 'ogg';

export type MusicTrack = {
  id: string;
  mood: string;
  title: string;
  format: AudioFormat;
  /** File size, when the library knows it, so huge files are skipped unread. */
  bytes?: number;
};

/** A shelf of background tracks sorted by mood (a local folder now, a hosted library later). */
export interface MusicLibrary {
  /** Identifies the library, for logs. */
  readonly id: string;
  list(mood: string): Promise<MusicTrack[]>;
  read(trackId: string): Promise<Uint8Array>;
}

export interface Storage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  exists(key: string): Promise<boolean>;
  /** Size in bytes, or null when missing; lets callers refuse huge files before reading them. */
  size?(key: string): Promise<number | null>;
  signedUrl(key: string, ttlSec: number): Promise<string>;
  delete(key: string): Promise<void>;
}

export type RenderResult = {
  videoKey: string;
  /** Missing when the thumbnail failed; the video is still usable. */
  thumbKey?: string;
  bytes: number;
  durationSec: number;
};

export interface Renderer {
  /** Changes when templates or scene components change, so cached renders are redone. */
  readonly cacheKey?: string;
  /** Decodes a stored audio file end to end; a file that fails here would fail the render. */
  checkAudio?(key: string): Promise<{ ok: true } | { ok: false; reason: string }>;
  render(
    input: RenderInput,
    out: { videoKey: string; thumbKey: string },
    onProgress: (progress: number) => void,
  ): Promise<RenderResult>;
}

export type JobRef = { jobId: string; type: string };

export interface Queue {
  enqueue(job: JobRef, opts?: { delaySec?: number; dedupeKey?: string }): Promise<void>;
}

/** Repository interfaces are filled in as the data model lands (Phase 1 file repo, Phase 3 Mongo). */
export interface Repo {
  projects: unknown;
  jobs: unknown;
  assets: unknown;
}

export type SocialAccount = { id: string; platform: 'instagram'; igUserId: string };

export interface Publisher {
  publishReel(
    account: SocialAccount,
    videoUrl: string,
    caption: string,
  ): Promise<{ mediaId: string; permalink: string }>;
}

export interface Logger {
  info(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
  error(obj: object, msg?: string): void;
}

export interface Clock {
  now(): Date;
}

/** What every pipeline step receives, whether it runs in the CLI, the dashboard or a worker. */
export type Context = {
  llm: LLM;
  tts: TTS;
  stt: Transcriber;
  /** Background pictures; when missing, scenes keep the plain template background. */
  images?: ImageGen;
  /** Stock photos (Pexels), for styles that show real photos (Documentary). */
  stock?: ImageGen;
  /** Background tracks by mood; when missing, the built-in tracks play. */
  music?: MusicLibrary;
  storage: Storage;
  renderer: Renderer;
  repo: Repo;
  log: Logger;
  clock: Clock;
};
