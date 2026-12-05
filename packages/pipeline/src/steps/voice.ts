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

export function voiceHash(scene: Scene, settings: Settings): string {
  return contentHash({
    text: normalizeForSpeech(scene.narration),
    voiceId: settings.voiceId,
    voiceModel: settings.voiceModel,
    speed: settings.voiceSpeed,
  });
}

/** Where a scene's voice metadata is stored; present means the scene needs no new audio. */
export function voiceMetaKey(scene: Scene, settings: Settings): string {
  return `audio/${scene.id}-${voiceHash(scene, settings)}.json`;
}

/** The text sent to the voice provider, whose length is what it bills. */
export function voiceText(scene: Scene): string {
  return normalizeForSpeech(scene.narration);
}

/** Synthesizes one scene, or reuses stored audio when the voice hash matches. */
export async function voiceScene(
  ctx: Context,
  scene: Scene,
  settings: Settings,
): Promise<{ meta: VoiceMeta; skipped: boolean; chars: number }> {
  const hash = voiceHash(scene, settings);
  const metaKey = voiceMetaKey(scene, settings);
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
            { model: settings.voiceModel, speed: settings.voiceSpeed, signal },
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
