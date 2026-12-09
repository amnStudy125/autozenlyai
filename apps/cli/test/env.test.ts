import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseOfflineCredits, readEnv, requireKeys } from '../src/env';

describe('parseOfflineCredits', () => {
  it('reads "used/limit" and ignores anything else', () => {
    expect(parseOfflineCredits('9900/10000')).toEqual({ used: 9_900, limit: 10_000 });
    expect(parseOfflineCredits(' 5 / 10 ')).toEqual({ used: 5, limit: 10 });
    expect(parseOfflineCredits(undefined)).toBeUndefined();
    expect(parseOfflineCredits('lots')).toBeUndefined();
    expect(parseOfflineCredits('5/0')).toBeUndefined();
  });
});

describe('voice provider', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('defaults to the free Kokoro voice and needs no ElevenLabs or Deepgram key for it', () => {
    vi.stubEnv('AUTOZENLY_VOICE_PROVIDER', '');
    vi.stubEnv('AUTOZENLY_OFFLINE', '');
    vi.stubEnv('ELEVENLABS_API_KEY', '');
    vi.stubEnv('DEEPGRAM_API_KEY', '');
    vi.stubEnv('KOKORO_PYTHON', '/opt/kokoro/python');
    const env = readEnv(false);
    expect(env.voiceProvider).toBe('kokoro');
    expect(env.offlineKokoro).toBe(false);
    expect(env.kokoroPython).toBe('/opt/kokoro/python');
    expect(() => requireKeys(env, { tts: true, stt: true })).not.toThrow();
  });

  it('still needs both keys for ElevenLabs, and rejects unknown providers', () => {
    vi.stubEnv('AUTOZENLY_OFFLINE', '');
    vi.stubEnv('ELEVENLABS_API_KEY', '');
    vi.stubEnv('DEEPGRAM_API_KEY', '');
    vi.stubEnv('AUTOZENLY_VOICE_PROVIDER', 'elevenlabs');
    expect(() => requireKeys(readEnv(false), { tts: true, stt: true })).toThrow(
      /ELEVENLABS_API_KEY, DEEPGRAM_API_KEY/,
    );
    vi.stubEnv('AUTOZENLY_VOICE_PROVIDER', 'robot');
    expect(() => readEnv(false)).toThrow(/must be "kokoro" or "elevenlabs"/);
  });

  it('speaks offline runs with Kokoro only when it is asked for explicitly', () => {
    vi.stubEnv('AUTOZENLY_VOICE_PROVIDER', 'kokoro');
    expect(readEnv(true).offlineKokoro).toBe(true);
  });
});
