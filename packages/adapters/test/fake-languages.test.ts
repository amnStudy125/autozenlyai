import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FakeLLM, sampleLanguage } from '../src/fakes';

const DEVANAGARI = /[ऀ-ॿ]/;
const VOICE_RULE = 'voiceText (required in every scene)';
type Out = {
  scenes: { narration: string; voiceText?: string; visual: { text?: string[] } }[];
};

async function plan(system: string): Promise<Out> {
  const llm = new FakeLLM();
  return (await llm.generateJSON(
    { system: `${system}\ntarget 30 seconds`, user: 'Topic: """Why we save money"""' },
    z.any(),
  )) as Out;
}

describe('offline sample script languages', () => {
  it('reads the language from the planner rules', () => {
    expect(sampleLanguage('- Language: Hindi. Write...')).toBe('hi');
    expect(sampleLanguage('- Language: Hinglish. Write...')).toBe('hinglish');
    expect(sampleLanguage('Write a storyboard')).toBe('en');
  });

  it('writes Hindi in Devanagari, captions and on-screen text included', async () => {
    const out = await plan('- Language: Hindi. Write narration in Devanagari.');
    expect(out.scenes).toHaveLength(6);
    for (const s of out.scenes.slice(1)) expect(s.narration).toMatch(DEVANAGARI);
    expect(out.scenes[1]?.visual.text?.join(' ')).toMatch(DEVANAGARI);
    expect(out.scenes[0]?.voiceText).toBeUndefined();
  });

  it('writes Hinglish in Roman letters with a Devanagari voiceText', async () => {
    const out = await plan(`- Language: Hinglish. Roman letters.\n${VOICE_RULE}`);
    for (const s of out.scenes) {
      expect(s.narration).not.toMatch(DEVANAGARI);
      expect(s.voiceText).toMatch(DEVANAGARI);
    }
    expect(out.scenes[1]?.narration).toContain('offline sample');
  });

  it('keeps the English sample for English', async () => {
    const out = await plan('Write a storyboard');
    expect(out.scenes[1]?.narration).toContain('offline sample storyboard');
    expect(out.scenes.every((s) => !DEVANAGARI.test(s.narration))).toBe(true);
  });
});
