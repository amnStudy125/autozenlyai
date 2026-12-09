import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  DeepgramTranscriber,
  ElevenLabsTTS,
  EstimateTranscriber,
  FakeImageGen,
  FakeLLM,
  FakeTranscriber,
  FakeTTS,
  FolderMusicLibrary,
  GeminiLLM,
  HiggsfieldImageGen,
  KokoroTTS,
  LocalStorage,
  OpenRouterLLM,
  PexelsStock,
} from '@autozenly/adapters';
import type { Context, ImageGen, TTS } from '@autozenly/core';
import { LocalRenderer } from '@autozenly/remotion';
import pino from 'pino';
import type { Env } from './env';
import { CappedTTS, voiceCharCap } from './voice-cap';

export function projectLogger(projectDir: string) {
  const dir = join(projectDir, 'logs');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `run-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
  return { log: pino(pino.destination({ dest: file, sync: true })), file };
}

function imageSource(env: Env): ImageGen | undefined {
  if (env.offline) return new FakeImageGen();
  if (env.imageProvider === 'higgsfield') {
    return new HiggsfieldImageGen({
      keyId: env.higgsfieldKeyId ?? '',
      keySecret: env.higgsfieldKeySecret ?? '',
      model: env.higgsfieldModel,
      resolution: env.higgsfieldResolution,
    });
  }
  return undefined;
}

/** Live runs started by the web app pass a hard character cap for the voice provider. */
function withVoiceCap(tts: TTS): TTS {
  const cap = voiceCharCap(process.env.AUTOZENLY_VOICE_CHAR_CAP);
  return cap === undefined ? tts : new CappedTTS(tts, cap);
}

function voice(env: Env): TTS {
  if (env.offline && !env.offlineKokoro) return new FakeTTS(env.offlineCredits);
  if (env.voiceProvider === 'kokoro') return new KokoroTTS({ python: env.kokoroPython });
  return withVoiceCap(new ElevenLabsTTS({ apiKey: env.elevenKey ?? '' }));
}

export function buildContext(env: Env, projectDir: string, log: pino.Logger): Context {
  return {
    llm: env.offline
      ? new FakeLLM()
      : env.llmProvider === 'openrouter'
        ? new OpenRouterLLM({
            apiKey: env.openrouterKey ?? '',
            model: env.openrouterModel,
            keyName: env.openrouterKeyName,
          })
        : new GeminiLLM({ apiKey: env.geminiKey ?? '', model: env.geminiModel }),
    tts: voice(env),
    stt: env.offline
      ? env.offlineKokoro
        ? new EstimateTranscriber()
        : new FakeTranscriber()
      : env.deepgramKey
        ? new DeepgramTranscriber({ apiKey: env.deepgramKey })
        : new EstimateTranscriber(),
    images: imageSource(env),
    // Offline runs make no API calls, so Documentary draws placeholder cards instead.
    ...(!env.offline && env.pexelsKey ? { stock: new PexelsStock({ apiKey: env.pexelsKey }) } : {}),
    music: new FolderMusicLibrary(env.musicDir),
    storage: new LocalStorage(projectDir),
    renderer: new LocalRenderer({
      projectRoot: projectDir,
      concurrency: env.renderConcurrency,
      browserExecutable: env.browserExecutable ?? null,
    }),
    repo: { projects: null, jobs: null, assets: null },
    log,
    clock: { now: () => new Date() },
  };
}
