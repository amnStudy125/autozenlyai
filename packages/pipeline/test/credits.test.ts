import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FakeLLM, FakeTranscriber, FakeTTS, LocalStorage } from '@autozenly/adapters';
import type { Context, TTS, TTSCredits } from '@autozenly/core';
import { afterEach, describe, expect, it } from 'vitest';
import { checkVoiceCredits, USAGE_LOG, usageDelta, usageLine } from '../src/credits';
import { make } from '../src/make';
import { DEFAULT_SETTINGS } from '../src/project';

const silent = { info() {}, warn() {}, error() {} };
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function ctxWith(tts: TTS, extra: Partial<Context> = {}): Context {
  return { tts, log: silent, ...extra } as unknown as Context;
}
const plan = (used: number, limit: number, resetsAt?: string): TTS => ({
  synthesize: () => Promise.reject(new Error('not used')),
  credits: async () => ({ used, limit, ...(resetsAt ? { resetsAt } : {}) }),
});

describe('checkVoiceCredits', () => {
  it('reports what is left and stays quiet when there is plenty', async () => {
    const c = await checkVoiceCredits(ctxWith(plan(1_000, 10_000)), 500);
    expect(c).toEqual({ left: 9_000, limit: 10_000, needed: 500 });
  });

  it('warns when the run leaves less than 10% of the plan', async () => {
    const c = await checkVoiceCredits(
      ctxWith(plan(8_800, 10_000, '2026-12-01T00:00:00.000Z')),
      400,
    );
    expect(c?.warning).toBe(
      'low voice credits: about 800 of 10,000 characters left after this run (resets 2026-12-01)',
    );
  });

  it('warns when the run needs more than is left', async () => {
    const c = await checkVoiceCredits(ctxWith(plan(9_900, 10_000)), 450);
    expect(c?.warning).toMatch(
      /^not enough voice credits: this run needs about 450 characters and 100 are left; voicing may stop/,
    );
  });

  it('skips the check when nothing needs voicing or the provider cannot say', async () => {
    let calls = 0;
    const counting: TTS = {
      synthesize: () => Promise.reject(new Error('not used')),
      credits: async () => {
        calls++;
        return null;
      },
    };
    expect(await checkVoiceCredits(ctxWith(counting), 0)).toBeNull();
    expect(calls).toBe(0);
    expect(await checkVoiceCredits(ctxWith(counting), 10)).toBeNull();
    expect(await checkVoiceCredits(ctxWith(new FakeTTS(null)), 10)).toBeNull();
    const none: TTS = { synthesize: () => Promise.reject(new Error('not used')) };
    expect(await checkVoiceCredits(ctxWith(none), 10)).toBeNull();
  });

  it('goes on without the check when it fails', async () => {
    const warns: unknown[] = [];
    const broken: TTS = {
      synthesize: () => Promise.reject(new Error('not used')),
      credits: () => Promise.reject(new Error('network down')),
    };
    const ctx = ctxWith(broken, {
      log: { info() {}, error() {}, warn: (o: unknown) => warns.push(o) },
    } as Partial<Context>);
    expect(await checkVoiceCredits(ctx, 10)).toBeNull();
    expect(warns).toHaveLength(1);
  });
});

describe('usage lines', () => {
  it('summarises a run and leaves out what was not used', () => {
    const before = { llmCalls: 1, ttsChars: 100, sttSec: 5, images: 0 };
    const after = { llmCalls: 2, ttsChars: 1_600, sttSec: 27.04, images: 6 };
    const d = usageDelta(before, after);
    expect(d).toEqual({ llmCalls: 1, ttsChars: 1_500, sttSec: 22, images: 6 });
    expect(usageLine(d)).toBe(
      '1 planner call, 1,500 voice characters, 22.0 s transcribed, 6 pictures',
    );
    expect(usageLine({ llmCalls: 0, ttsChars: 0, sttSec: 0, images: 0 })).toBe('no paid calls');
  });
});

function project(credits: TTSCredits | null) {
  const dir = mkdtempSync(join(tmpdir(), 'az-credits-'));
  dirs.push(dir);
  writeFileSync(
    join(dir, 'input.json'),
    JSON.stringify({
      mode: 'topic',
      topic: 'Why is the sky blue?',
      settings: { ...DEFAULT_SETTINGS, lengthSec: 30 },
      createdAt: '2026-11-19T00:00:00Z',
    }),
  );
  const fake = new FakeTTS(credits);
  const asked: number[] = [];
  const tts: TTS = {
    synthesize: (...a) => fake.synthesize(...a),
    credits: async () => {
      asked.push(1);
      return fake.credits();
    },
  };
  const storage = new LocalStorage(dir);
  const ctx: Context = {
    llm: new FakeLLM(),
    tts,
    stt: new FakeTranscriber(),
    storage,
    renderer: {
      async render(_i, out) {
        await storage.put(out.videoKey, new Uint8Array([1]), 'video/mp4');
        return { videoKey: out.videoKey, bytes: 1, durationSec: 1 };
      },
    },
    repo: { projects: null, jobs: null, assets: null },
    log: silent,
    clock: { now: () => new Date('2026-11-20T08:00:00Z') },
  };
  const usageLog = () => {
    try {
      return readFileSync(join(dir, USAGE_LOG), 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l));
    } catch {
      return [];
    }
  };
  return { ctx, asked, usageLog };
}

describe('make credit logging', () => {
  it('checks credits before voicing, logs the run, and logs nothing when all is cached', async () => {
    const { ctx, asked, usageLog } = project({ used: 9_000, limit: 10_000 });
    const progress: string[] = [];
    const res = await make(ctx, {
      slug: 'sky',
      onProgress: (step, msg) => progress.push(`${step} ${msg}`),
    });
    expect(asked).toHaveLength(1);
    expect(
      progress.some((p) => /^voice voice credits: 1,000 of 10,000 characters left/.test(p)),
    ).toBe(true);
    expect(res.used?.llmCalls).toBe(1);
    expect(res.used?.ttsChars).toBeGreaterThan(0);

    const log = usageLog();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({
      at: '2026-11-20T08:00:00.000Z',
      slug: 'sky',
      outcome: 'done',
      used: res.used,
      voiceCredits: { leftBefore: 1_000, limit: 10_000 },
    });

    // Nothing new to voice: no credit check, no new usage line.
    const again = await make(ctx, { slug: 'sky' });
    expect(asked).toHaveLength(1);
    expect(again.used).toEqual({ llmCalls: 0, ttsChars: 0, sttSec: 0, images: 0 });
    expect(usageLog()).toHaveLength(1);
  });

  it('records the low-credit warning on the voice step', async () => {
    const { ctx } = project({ used: 9_990, limit: 10_000 });
    const res = await make(ctx, { slug: 'sky', until: 'voice' });
    expect(res.state.steps.voice?.warnings?.[0]).toMatch(/^not enough voice credits/);
  });

  it('logs a failed run too, so spent credits are never lost from the totals', async () => {
    const { ctx, usageLog } = project({ used: 0, limit: 10_000 });
    let n = 0;
    const real = ctx.tts.synthesize.bind(ctx.tts);
    ctx.tts.synthesize = (...a) => (++n > 2 ? Promise.reject(new Error('boom')) : real(...a));
    await expect(make(ctx, { slug: 'sky', until: 'voice', voiceConcurrency: 1 })).rejects.toThrow();
    const log = usageLog();
    expect(log).toHaveLength(1);
    expect(log[0].outcome).toBe('failed');
    expect(log[0].used.ttsChars).toBeGreaterThan(0);
  });
});
