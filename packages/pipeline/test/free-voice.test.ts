import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EstimateTranscriber, FakeLLM, FakeTranscriber, LocalStorage } from '@autozenly/adapters';
import { type Context, narrationTokens, type Scene, Storyboard } from '@autozenly/core';
import { afterEach, describe, expect, it } from 'vitest';
import { estimateTimings } from '../src/align';
import { DEFAULT_SETTINGS } from '../src/project';
import { ENABLED_VISUALS, languageRules, planPrompt, revisionPrompt } from '../src/prompts';
import { plan } from '../src/steps/plan';
import { timeScene } from '../src/steps/timing';
import { type VoiceMeta, voiceHash, voiceText } from '../src/steps/voice';

const silent = { info() {}, warn() {}, error() {} };
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function scene(narration: string, extra: Partial<Scene> = {}): Scene {
  return {
    id: 's1',
    role: 'hook',
    narration,
    visual: { type: 'big_statement', text: ['Hi'] },
    emphasis: [],
    estDurationSec: 2,
    ...extra,
  };
}

describe('voice text and audio identity', () => {
  it('reads the Devanagari voiceText when a scene has one, else the narration', () => {
    expect(
      voiceText(scene('Paisa bhi paisa kamata hai', { voiceText: 'पैसा भी पैसा कमाता है' })),
    ).toBe('पैसा भी पैसा कमाता है');
    expect(voiceText(scene('Plants make food.'))).toBe('Plants make food.');
  });

  it('keeps the old audio hash for ElevenLabs in English, and changes it for Kokoro or Hindi', () => {
    const s = scene('Plants make food.');
    const old = voiceHash(s, DEFAULT_SETTINGS);
    expect(voiceHash(s, DEFAULT_SETTINGS, 'elevenlabs')).toBe(old);
    expect(voiceHash(s, { ...DEFAULT_SETTINGS, language: 'en' })).toBe(old);
    expect(voiceHash(s, DEFAULT_SETTINGS, 'kokoro')).not.toBe(old);
    expect(voiceHash(s, { ...DEFAULT_SETTINGS, language: 'hinglish' })).not.toBe(old);
  });
});

describe('estimateTimings', () => {
  it('spreads words over the whole clip, longer words longer, with pauses at punctuation', () => {
    const words = estimateTimings('Hi there, wonderful world.', 4_000);
    expect(words.map((w) => w.text)).toEqual(['Hi', 'there,', 'wonderful', 'world.']);
    expect(words[0]?.startMs).toBe(0);
    for (let i = 1; i < words.length; i++) {
      expect(words[i]?.startMs).toBeGreaterThanOrEqual(words[i - 1]?.endMs ?? 0);
    }
    const len = (i: number) => (words[i]?.endMs ?? 0) - (words[i]?.startMs ?? 0);
    expect(len(2)).toBeGreaterThan(len(0));
    // A pause follows "there," before "wonderful" starts.
    expect(words[2]?.startMs).toBeGreaterThan(words[1]?.endMs ?? 0);
    expect(words.at(-1)?.endMs).toBeLessThanOrEqual(4_000);
    expect(estimateTimings('', 1_000)).toEqual([]);
  });

  it('keeps Devanagari words whole', () => {
    expect(narrationTokens('पैसा भी पैसा कमाता है।')).toEqual(['पैसा', 'भी', 'पैसा', 'कमाता', 'है']);
    expect(estimateTimings('आसमान नीला है।', 1_500).map((w) => w.text)).toEqual([
      'आसमान',
      'नीला',
      'है।',
    ]);
  });
});

describe('timeScene without a transcriber', () => {
  const voice: VoiceMeta = {
    audioKey: 'audio/s1.wav',
    hash: 'h',
    format: 'wav',
    durationMs: 2_000,
  };
  function ctx(stt: Context['stt']): Context {
    const dir = mkdtempSync(join(tmpdir(), 'az-timing-'));
    dirs.push(dir);
    return { stt, storage: new LocalStorage(dir), log: silent } as unknown as Context;
  }

  it('estimates from the text, caches it, and does not count it as a failed transcription', async () => {
    const c = ctx(new EstimateTranscriber());
    const first = await timeScene(c, scene('Plants make their own food.'), voice);
    expect(first).toMatchObject({ fallback: false, estimated: true, skipped: false });
    expect(first.timing.words).toHaveLength(5);
    const again = await timeScene(c, scene('Plants make their own food.'), voice);
    expect(again.skipped).toBe(true);
  });

  it('estimates Hindi and Hinglish videos even when a transcriber is set up', async () => {
    const res = await timeScene(
      ctx(new FakeTranscriber()),
      scene('Paisa bhi kamata hai'),
      voice,
      false,
      {
        language: 'hinglish',
      },
    );
    expect(res).toMatchObject({ fallback: false, estimated: true });
  });
});

describe('Hindi and Hinglish storyboards', () => {
  const base = (language: 'hi' | 'hinglish', voice?: string) => ({
    title: 'T',
    settings: { ...DEFAULT_SETTINGS, language },
    scenes: ['hook', 'body', 'body', 'body', 'closing'].map((role, i) => ({
      ...scene('Paisa bhi paisa kamata hai'),
      id: `s${i + 1}`,
      role,
      ...(voice ? { voiceText: voice } : {}),
    })),
  });

  it('needs a Devanagari voiceText in every Hinglish scene', () => {
    expect(Storyboard.safeParse(base('hinglish')).success).toBe(false);
    expect(Storyboard.safeParse(base('hinglish', 'पैसा भी पैसा कमाता है')).success).toBe(true);
    expect(Storyboard.safeParse(base('hi')).success).toBe(true);
  });

  it('asks the script writer for the language, and leaves the English prompt as it was', () => {
    expect(languageRules(undefined)).toEqual([]);
    expect(languageRules('en')).toEqual([]);
    const en = planPrompt({ mode: 'topic', topic: 'Tea' }, DEFAULT_SETTINGS).system;
    expect(en).toContain('not in English');
    const hinglish = planPrompt(
      { mode: 'topic', topic: 'Chai' },
      { ...DEFAULT_SETTINGS, language: 'hinglish' },
    ).system;
    expect(hinglish).not.toContain('not in English');
    expect(hinglish).toContain('voiceText (required in every scene)');
    const hi = planPrompt({ mode: 'topic', topic: 'चाय' }, { ...DEFAULT_SETTINGS, language: 'hi' });
    expect(hi.system).toContain('Devanagari');
    const sb = Storyboard.parse(base('hinglish', 'पैसा भी पैसा कमाता है'));
    expect(revisionPrompt(sb, 'shorter').system).toContain('update its voiceText');
  });
});

describe('offline Hinglish planning', () => {
  it('the stand-in planner writes a voiceText for every scene, so offline Hinglish runs work', async () => {
    const ctx = { llm: new FakeLLM(), log: silent } as unknown as Context;
    const sb = await plan(
      ctx,
      { mode: 'topic', topic: 'Compound interest' },
      { ...DEFAULT_SETTINGS, language: 'hinglish' },
      { enabledVisuals: ENABLED_VISUALS },
    );
    expect(sb.scenes.every((s) => Boolean(s.voiceText))).toBe(true);
    const en = await plan(ctx, { mode: 'topic', topic: 'Tea' }, DEFAULT_SETTINGS, {
      enabledVisuals: ENABLED_VISUALS,
    });
    expect(en.scenes.some((s) => s.voiceText)).toBe(false);
  });
});
