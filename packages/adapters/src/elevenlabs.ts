import type { CharTiming, TTS, TTSCredits, TTSResult, VoiceRef } from '@autozenly/core';
import { StepError } from '@autozenly/core';
import { httpError } from './http';

/** Premade ElevenLabs voices, by the short names used in settings. */
export const VOICES: Record<string, string> = {
  brian: 'nPczCjzI2devNBz1zQrb',
  sarah: 'EXAVITQu4vr4xnSDxMaL',
  george: 'JBFqnCBsd6RMkjVDRZzb',
  alice: 'Xb7hH8MSUJpSbSDYk0k2',
  daniel: 'onwK4e9ZLuTAKqWW03F9',
};

type WithTimestamps = {
  audio_base64: string;
  alignment?: {
    characters: string[];
    character_start_times_seconds: number[];
    character_end_times_seconds: number[];
  };
};

export class ElevenLabsTTS implements TTS {
  private readonly apiKey: string;

  constructor(opts: { apiKey: string }) {
    this.apiKey = opts.apiKey;
  }

  async synthesize(
    text: string,
    voice: VoiceRef,
    opts: { model: string; speed: number; signal?: AbortSignal },
  ): Promise<TTSResult> {
    const voiceId = VOICES[voice.id.toLowerCase()] ?? voice.id;
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`;
    const res = await fetch(url, {
      signal: opts.signal,
      method: 'POST',
      headers: { 'content-type': 'application/json', 'xi-api-key': this.apiKey },
      body: JSON.stringify({
        text,
        model_id: opts.model,
        voice_settings: { speed: opts.speed },
      }),
    });
    if (res.status === 401) {
      const body = await res.text();
      if (body.includes('quota')) {
        throw new StepError('ELEVENLABS_CREDITS', 'ElevenLabs credits exhausted', false);
      }
      throw new StepError(
        'ELEVENLABS_AUTH',
        `ElevenLabs rejected the API key: ${body.slice(0, 200)}`,
        false,
      );
    }
    if (res.status === 404) {
      throw new StepError('VOICE_NOT_FOUND', `ElevenLabs voice not found: ${voice.id}`, false);
    }
    if (!res.ok) throw await httpError('elevenlabs', res);
    const data = (await res.json()) as WithTimestamps;
    const audio = new Uint8Array(Buffer.from(data.audio_base64, 'base64'));
    const a = data.alignment;
    const charTimings: CharTiming[] = a
      ? a.characters.map((char, i) => ({
          char,
          startMs: Math.round((a.character_start_times_seconds[i] ?? 0) * 1000),
          endMs: Math.round((a.character_end_times_seconds[i] ?? 0) * 1000),
        }))
      : [];
    const durationMs = charTimings.length
      ? (charTimings.at(-1)?.endMs ?? 0) + 150
      : estimateMp3DurationMs(audio.byteLength);
    return { audio, format: 'mp3', durationMs, charTimings };
  }

  credits(signal?: AbortSignal): Promise<TTSCredits | null> {
    return elevenLabsCredits(this.apiKey, signal);
  }
}

type Subscription = {
  character_count?: number;
  character_limit?: number;
  next_character_count_reset_unix?: number | null;
};

/**
 * Reads the plan's character usage from GET /v1/user/subscription. Keys without the user-read
 * permission get 401/403; those return null so the run goes on without the credit check.
 */
export async function elevenLabsCredits(
  apiKey: string,
  signal?: AbortSignal,
): Promise<TTSCredits | null> {
  const res = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
    signal,
    headers: { 'xi-api-key': apiKey },
  });
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw await httpError('elevenlabs', res);
  const data = (await res.json()) as Subscription;
  const used = data.character_count;
  const limit = data.character_limit;
  if (typeof used !== 'number' || typeof limit !== 'number' || limit <= 0) return null;
  const reset = data.next_character_count_reset_unix;
  return {
    used,
    limit,
    ...(typeof reset === 'number' ? { resetsAt: new Date(reset * 1000).toISOString() } : {}),
  };
}

/** 128 kbps CBR: bytes × 8 / 128 000 seconds. */
function estimateMp3DurationMs(bytes: number): number {
  return Math.round((bytes * 8) / 128);
}
