import {
  type Context,
  contentHash,
  type Scene,
  type SceneTiming,
  type Word,
} from '@autozenly/core';
import { alignWords, evenSpacing } from '../align';
import { withRetry, withTimeout } from '../retry';
import type { VoiceMeta } from './voice';

const RETRY_DELAYS = [2_000, 8_000, 30_000];

/** Groups ElevenLabs character timings into words (fallback when transcription fails). */
export function wordsFromChars(meta: VoiceMeta): Word[] {
  const words: Word[] = [];
  let cur: Word | null = null;
  for (const c of meta.charTimings ?? []) {
    if (/\s/.test(c.char)) {
      if (cur) words.push(cur);
      cur = null;
    } else if (cur) {
      cur.text += c.char;
      cur.endMs = c.endMs;
    } else {
      cur = { text: c.char, startMs: c.startMs, endMs: c.endMs };
    }
  }
  if (cur) words.push(cur);
  return words;
}

/**
 * Word timings for one scene: Deepgram → char timings → even spacing. Only real transcriptions
 * are cached; a fallback result is returned with `fallback: true` and retried on the next run.
 */
export async function timeScene(
  ctx: Context,
  scene: Scene,
  voice: VoiceMeta,
  force = false,
): Promise<{ timing: SceneTiming; skipped: boolean; fallback: boolean; hash: string }> {
  const hash = contentHash({ voice: voice.hash, model: ctx.stt.modelId, script: scene.narration });
  const key = `timing/${scene.id}-${hash}.json`;
  const cached = force ? null : await ctx.storage.get(key);
  if (cached) {
    const timing = JSON.parse(new TextDecoder().decode(cached)) as SceneTiming;
    return { timing, skipped: true, fallback: false, hash };
  }

  let words: Word[];
  let fallback = false;
  try {
    const audio = await ctx.storage.get(voice.audioKey);
    if (!audio) throw new Error(`audio missing: ${voice.audioKey}`);
    const transcript = await withRetry(
      () =>
        withTimeout(
          (signal) => ctx.stt.wordTimestamps(audio, { language: 'en', signal }),
          30_000,
          'STT_TIMEOUT',
        ),
      RETRY_DELAYS,
    );
    words = alignWords(scene.narration, transcript, voice.durationMs);
  } catch (err) {
    ctx.log.warn(
      { step: 'timing', sceneId: scene.id, err: String(err) },
      'transcription failed, using estimated timing (not cached)',
    );
    fallback = true;
    const chars = wordsFromChars(voice);
    words = chars.length
      ? alignWords(scene.narration, chars, voice.durationMs)
      : evenSpacing(scene.narration.split(/\s+/).filter(Boolean), voice.durationMs);
  }

  const timing: SceneTiming = {
    sceneId: scene.id,
    audioKey: voice.audioKey,
    durationMs: voice.durationMs,
    words,
  };
  if (!fallback) {
    await ctx.storage.put(
      key,
      new TextEncoder().encode(JSON.stringify(timing)),
      'application/json',
    );
  }
  return { timing, skipped: false, fallback, hash };
}
