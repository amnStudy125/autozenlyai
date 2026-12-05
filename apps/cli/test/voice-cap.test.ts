import { StepError, type TTS } from '@autozenly/core';
import { describe, expect, it } from 'vitest';
import { CappedTTS, voiceCharCap } from '../src/voice-cap';

const voice = { id: 'v' };
const opts = { model: 'm', speed: 1 };

function fake(fail = false) {
  const calls: string[] = [];
  const tts: TTS = {
    synthesize: async (text) => {
      calls.push(text);
      if (fail) throw new StepError('VOICE_TIMEOUT', 'timed out', true);
      return { audio: new Uint8Array(), format: 'mp3', durationSec: 1 } as never;
    },
  };
  return { tts, calls };
}

describe('CappedTTS', () => {
  it('stops before a call would go over the cap', async () => {
    const { tts, calls } = fake();
    const capped = new CappedTTS(tts, 10);
    await capped.synthesize('abcdef', voice, opts);
    await expect(capped.synthesize('ghijk', voice, opts)).rejects.toMatchObject({
      code: 'VOICE_CAP',
      retryable: false,
    });
    expect(calls).toEqual(['abcdef']);
    expect(capped.charsSent).toBe(6);
  });

  it('counts failed calls, so retries spend from the same budget', async () => {
    const { tts, calls } = fake(true);
    const capped = new CappedTTS(tts, 10);
    await expect(capped.synthesize('abcd', voice, opts)).rejects.toThrow('timed out');
    await expect(capped.synthesize('abcd', voice, opts)).rejects.toThrow('timed out');
    await expect(capped.synthesize('abcd', voice, opts)).rejects.toMatchObject({
      code: 'VOICE_CAP',
    });
    expect(calls).toHaveLength(2);
  });

  it('reads the cap from the environment', () => {
    expect(voiceCharCap(undefined)).toBeUndefined();
    expect(voiceCharCap('abc')).toBeUndefined();
    expect(voiceCharCap('0')).toBeUndefined();
    expect(voiceCharCap('1500')).toBe(1500);
  });
});
