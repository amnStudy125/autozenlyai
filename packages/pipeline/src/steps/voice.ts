import {
  type Context,
  contentHash,
  type Scene,
  type Settings,
  type TTSResult,
} from '@autozenly/core';
import { normalizeForSpeech } from '../normalize';
import { withRetry, withTimeout } from '../retry';

export type VoiceMeta = Omit<TTSResult, 'audio'> & { audioKey: string; hash: string };

const RETRY_DELAYS = [5_000, 15_000, 45_000, 120_000, 300_000];

/**
 * Identifies a scene's audio. The provider and language are only added when they differ from
 * the original ElevenLabs/English setup, so audio made before they existed is still reused.
 */
export function voiceHash(scene: Scene, settings: Settings, provider = 'elevenlabs'): string {
  return contentHash({
    text: voiceText(scene),
    voiceId: settings.voiceId,
    voiceModel: settings.voiceModel,
    speed: settings.voiceSpeed,
    ...(provider !== 'elevenlabs' ? { provider } : {}),
    ...(settings.language && settings.language !== 'en' ? { language: settings.language } : {}),
  });
}

/** Where a scene's voice metadata is stored; present means the scene needs no new audio. */
export function voiceMetaKey(scene: Scene, settings: Settings, provider?: string): string {
  return `audio/${scene.id}-${voiceHash(scene, settings, provider)}.json`;
}

/**
 * The text sent to the voice provider, whose length is what it bills: the scene's voiceText
 * (Devanagari for Hinglish) when it has one, otherwise its narration.
 */
export function voiceText(scene: Scene): string {
  return normalizeForSpeech(scene.voiceText?.trim() || scene.narration);
}

/** Synthesizes one scene, or reuses stored audio when the voice hash matches. */
export async function voiceScene(
  ctx: Context,
  scene: Scene,
  settings: Settings,
): Promise<{ meta: VoiceMeta; skipped: boolean; chars: number }> {
  const hash = voiceHash(scene, settings, ctx.tts.providerId);
  const metaKey = voiceMetaKey(scene, settings, ctx.tts.providerId);
  const text = voiceText(scene);
  const cached = await ctx.storage.get(metaKey);
  if (cached) {
    return { meta: JSON.parse(new TextDecoder().decode(cached)), skipped: true, chars: 0 };
  }

  const result = await withRetry(
    () =>
      withTimeout(
        (signal) =>
          ctx.tts.synthesize(
            text,
            { id: settings.voiceId },
            {
              model: settings.voiceModel,
              speed: settings.voiceSpeed,
              language: settings.language ?? 'en',
              signal,
            },
          ),
        60_000,
        'VOICE_TIMEOUT',
      ),
    RETRY_DELAYS,
    (err, attempt) =>
      ctx.log.warn({ step: 'voice', sceneId: scene.id, attempt, err: String(err) }, 'retrying'),
  );

  const audioKey = `audio/${scene.id}-${hash}.${result.format}`;
  await ctx.storage.put(
    audioKey,
    result.audio,
    result.format === 'mp3' ? 'audio/mpeg' : 'audio/wav',
  );
  const { audio: _audio, ...rest } = result;
  const meta: VoiceMeta = { ...rest, audioKey, hash };
  await ctx.storage.put(
    metaKey,
    new TextEncoder().encode(JSON.stringify(meta)),
    'application/json',
  );
  return { meta, skipped: false, chars: text.length };
}
