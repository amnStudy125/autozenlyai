import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { config } from 'dotenv';

/** Repository root: the nearest folder holding pnpm-workspace.yaml. */
export function repoRoot(): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) {
    const up = dirname(dir);
    if (up === dir) return process.cwd();
    dir = up;
  }
  return dir;
}

export const ROOT = repoRoot();
config({ path: join(ROOT, '.env'), quiet: true });

export const PROJECTS_DIR = resolve(process.env.AUTOZENLY_PROJECTS_DIR ?? join(ROOT, 'projects'));

export type LLMProvider = 'gemini' | 'openrouter';

/** Where scene background pictures come from. Stock-photo sources plug in here later. */
export type ImageProvider = 'higgsfield' | 'none';

/** Who speaks the narration: the free local Kokoro voice, or ElevenLabs (paid). */
export type VoiceProvider = 'kokoro' | 'elevenlabs';

/** Where the voice-trial setup puts the Kokoro venv; KOKORO_PYTHON overrides it. */
export const DEFAULT_KOKORO_PYTHON = join(homedir(), 'autozenly-tts', '.venv', 'bin', 'python');

/** Recommended OpenRouter model for writing storyboards; override with OPENROUTER_MODEL. */
export const DEFAULT_OPENROUTER_MODEL = 'anthropic/claude-sonnet-5.5';

export type Env = {
  offline: boolean;
  llmProvider: LLMProvider;
  openrouterKey?: string;
  /** The .env variable the OpenRouter key was read from. */
  openrouterKeyName: string;
  openrouterModel: string;
  geminiKey?: string;
  geminiModel: string;
  elevenKey?: string;
  elevenModel: string;
  voiceProvider: VoiceProvider;
  /**
   * Offline runs use the silent stand-in voice, unless AUTOZENLY_VOICE_PROVIDER=kokoro is set
   * explicitly: Kokoro is free, so it can speak offline runs too.
   */
  offlineKokoro: boolean;
  kokoroPython?: string;
  deepgramKey?: string;
  imageProvider: ImageProvider;
  /** Set when only one of the two Higgsfield keys is in .env, so pictures stay off. */
  imageKeyWarning?: string;
  higgsfieldKeyId?: string;
  higgsfieldKeySecret?: string;
  higgsfieldModel: string;
  higgsfieldResolution: '1k' | '2k';
  /** Stock photos for the Documentary style (free key from pexels.com/api). Never printed. */
  pexelsKey?: string;
  renderConcurrency?: number;
  browserExecutable?: string;
  /** Folder of background tracks, one sub-folder per mood. */
  musicDir: string;
  /** Offline only: pretend voice-credit usage, from AUTOZENLY_OFFLINE_CREDITS="used/limit". */
  offlineCredits?: { used: number; limit: number };
};

/** "9900/10000" → { used: 9900, limit: 10000 }; anything else is ignored. */
export function parseOfflineCredits(v: string | undefined): Env['offlineCredits'] {
  const m = v?.trim().match(/^(\d+)\s*\/\s*(\d+)$/);
  if (!m) return undefined;
  const used = Number(m[1]);
  const limit = Number(m[2]);
  return limit > 0 ? { used, limit } : undefined;
}

export function readEnv(offline: boolean): Env {
  const e = process.env;
  // LLM_PROVIDER picks the planner; AI_PROVIDER is accepted too. With neither set, an
  // OpenRouter key selects OpenRouter, otherwise Gemini.
  // An OpenRouter key (sk-or-...) saved as OPENAI_API_KEY is accepted too.
  const openrouterKey =
    e.OPENROUTER_API_KEY || (e.OPENAI_API_KEY?.startsWith('sk-or-') ? e.OPENAI_API_KEY : undefined);
  const named = (e.LLM_PROVIDER || e.AI_PROVIDER || '').trim().toLowerCase();
  if (
    !offline &&
    e.AUTOZENLY_OFFLINE !== '1' &&
    named &&
    named !== 'gemini' &&
    named !== 'openrouter'
  ) {
    throw new Error(`LLM_PROVIDER must be "openrouter" or "gemini", not "${named}".`);
  }
  const llmProvider: LLMProvider =
    (named as LLMProvider) || (openrouterKey ? 'openrouter' : 'gemini');
  // IMAGE_PROVIDER picks the picture source; with it unset, Higgsfield keys turn pictures on.
  const hfId = e.HF_API_KEY_ID?.trim() || undefined;
  const hfSecret = e.HF_API_KEY_SECRET?.trim() || undefined;
  const namedImages = (e.IMAGE_PROVIDER || '').trim().toLowerCase();
  if (
    !offline &&
    e.AUTOZENLY_OFFLINE !== '1' &&
    namedImages &&
    namedImages !== 'higgsfield' &&
    namedImages !== 'none'
  ) {
    throw new Error(`IMAGE_PROVIDER must be "higgsfield" or "none", not "${namedImages}".`);
  }
  const imageProvider: ImageProvider =
    namedImages === 'higgsfield' || namedImages === 'none'
      ? namedImages
      : hfId && hfSecret
        ? 'higgsfield'
        : 'none';
  const namedVoice = (e.AUTOZENLY_VOICE_PROVIDER || '').trim().toLowerCase();
  if (namedVoice && namedVoice !== 'kokoro' && namedVoice !== 'elevenlabs') {
    throw new Error(
      `AUTOZENLY_VOICE_PROVIDER must be "kokoro" or "elevenlabs", not "${namedVoice}".`,
    );
  }
  const kokoroPython =
    e.KOKORO_PYTHON?.trim() ||
    (existsSync(DEFAULT_KOKORO_PYTHON) ? DEFAULT_KOKORO_PYTHON : undefined);
  const resolution = (e.HIGGSFIELD_IMAGE_RESOLUTION || '1k').trim().toLowerCase();
  return {
    offline: offline || e.AUTOZENLY_OFFLINE === '1',
    llmProvider,
    openrouterKey: openrouterKey || undefined,
    openrouterKeyName: e.OPENROUTER_API_KEY ? 'OPENROUTER_API_KEY' : 'OPENAI_API_KEY',
    openrouterModel: e.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
    geminiKey: e.GEMINI_API_KEY || undefined,
    geminiModel: e.GEMINI_MODEL || 'gemini-3.8-flash',
    elevenKey: e.ELEVENLABS_API_KEY || undefined,
    elevenModel: e.ELEVENLABS_MODEL || 'eleven_flash_v2_5',
    voiceProvider: (namedVoice as VoiceProvider) || 'kokoro',
    offlineKokoro: namedVoice === 'kokoro',
    kokoroPython,
    deepgramKey: e.DEEPGRAM_API_KEY || undefined,
    imageProvider,
    ...(!namedImages && Boolean(hfId) !== Boolean(hfSecret)
      ? {
          imageKeyWarning: `only ${hfId ? 'HF_API_KEY_ID' : 'HF_API_KEY_SECRET'} is set in .env; add ${hfId ? 'HF_API_KEY_SECRET' : 'HF_API_KEY_ID'} too, or Higgsfield pictures stay off`,
        }
      : {}),
    higgsfieldKeyId: hfId,
    higgsfieldKeySecret: hfSecret,
    higgsfieldModel: e.HIGGSFIELD_IMAGE_MODEL?.trim() || 'z-image/turbo',
    higgsfieldResolution: resolution === '2k' ? '2k' : '1k',
    pexelsKey: e.PEXELS_API_KEY?.trim() || undefined,
    renderConcurrency: e.RENDER_CONCURRENCY ? Number(e.RENDER_CONCURRENCY) : undefined,
    browserExecutable: e.REMOTION_BROWSER_EXECUTABLE || undefined,
    musicDir: resolve(e.AUTOZENLY_MUSIC_DIR?.trim() || join(ROOT, 'music-library')),
    ...(offline || e.AUTOZENLY_OFFLINE === '1'
      ? { offlineCredits: parseOfflineCredits(e.AUTOZENLY_OFFLINE_CREDITS) }
      : {}),
  };
}

/** Fails before any work starts, naming every missing key the requested steps need. */
export function requireKeys(
  env: Env,
  needs: { llm?: boolean; tts?: boolean; stt?: boolean; images?: boolean },
): void {
  if (env.offline) return;
  const missing = [
    needs.llm && env.llmProvider === 'gemini' && !env.geminiKey && 'GEMINI_API_KEY',
    needs.llm && env.llmProvider === 'openrouter' && !env.openrouterKey && 'OPENROUTER_API_KEY',
    needs.tts && env.voiceProvider === 'elevenlabs' && !env.elevenKey && 'ELEVENLABS_API_KEY',
    // Without a Deepgram key, caption timings are estimated from the text instead.
    needs.stt && env.voiceProvider === 'elevenlabs' && !env.deepgramKey && 'DEEPGRAM_API_KEY',
    needs.images && env.imageProvider === 'higgsfield' && !env.higgsfieldKeyId && 'HF_API_KEY_ID',
    needs.images &&
      env.imageProvider === 'higgsfield' &&
      !env.higgsfieldKeySecret &&
      'HF_API_KEY_SECRET',
  ].filter(Boolean);
  if (missing.length) {
    const openaiOnly =
      missing.includes('GEMINI_API_KEY') && process.env.OPENAI_API_KEY && !env.openrouterKey;
    const hint = openaiOnly
      ? ' Note: OPENAI_API_KEY is set, but direct OpenAI keys are not supported. Use an OpenRouter key (sk-or-...) as OPENROUTER_API_KEY; OpenRouter gives access to GPT models too.'
      : '';
    throw new Error(
      `Missing ${missing.join(', ')} in .env. Add the key(s), or run with --offline to use stand-ins.${hint}`,
    );
  }
}
