import { FakeLLM } from '@autozenly/adapters';
import { type Context, type LLM, StepError } from '@autozenly/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, slugify } from '../src/project';
import { ENABLED_VISUALS } from '../src/prompts';
import { isRetryable, withTimeout } from '../src/retry';
import { plan } from '../src/steps/plan';

const silent = { info() {}, warn() {}, error() {} };

describe('withTimeout', () => {
  it('aborts the underlying request when it times out', async () => {
    let seen: AbortSignal | undefined;
    const p = withTimeout(
      (signal) => {
        seen = signal;
        return new Promise<never>(() => {});
      },
      20,
      'X_TIMEOUT',
    );
    await expect(p).rejects.toMatchObject({ code: 'X_TIMEOUT', retryable: true });
    expect(seen?.aborted).toBe(true);
  });
});

describe('isRetryable', () => {
  it('retries network failures but not plain code bugs', () => {
    expect(isRetryable(new TypeError('fetch failed'))).toBe(true);
    expect(isRetryable(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(
      false,
    );
    expect(isRetryable(new StepError('X', 'y', true))).toBe(true);
  });
});

describe('plan', () => {
  it('repairs a storyboard that breaks a whole-storyboard rule', async () => {
    const fake = new FakeLLM();
    const prompts: string[] = [];
    const llm: LLM = {
      modelId: 'stub',
      async generateJSON(prompt, schema, opts) {
        prompts.push(prompt.user);
        const out = (await fake.generateJSON(prompt, schema)) as {
          scenes: { role: string }[];
        };
        if (prompts.length === 1) (out.scenes.at(-1) as { role: string }).role = 'body';
        void opts;
        return out as never;
      },
    };
    const ctx = { llm, log: silent } as unknown as Context;
    const sb = await plan(
      ctx,
      { mode: 'topic', topic: 'Why is the sky blue?' },
      { ...DEFAULT_SETTINGS, lengthSec: 30 },
      { enabledVisuals: ENABLED_VISUALS },
    );
    expect(sb.scenes.at(-1)?.role).toBe('closing');
    expect(prompts.length).toBeGreaterThanOrEqual(2);
    expect(prompts[1]).toContain('closing'); // repair prompt names the broken rule
  });

  it('fails with a readable PLAN_INVALID error when repairs run out', async () => {
    const fake = new FakeLLM();
    const llm: LLM = {
      modelId: 'stub',
      async generateJSON(prompt, schema) {
        const out = (await fake.generateJSON(prompt, schema)) as { scenes: { role: string }[] };
        (out.scenes.at(-1) as { role: string }).role = 'body';
        return out as never;
      },
    };
    const ctx = { llm, log: silent } as unknown as Context;
    const err = await plan(
      ctx,
      { mode: 'topic', topic: 'Why is the sky blue?' },
      DEFAULT_SETTINGS,
      { enabledVisuals: ENABLED_VISUALS },
    ).catch((e) => e);
    expect(err).toBeInstanceOf(StepError);
    expect(err.code).toBe('PLAN_INVALID');
    expect(err.message).toMatch(/^scenes/);
  });
});

describe('slugify', () => {
  it('keeps non-Latin letters and drops emoji and accents', () => {
    expect(slugify('क्या है AI? 🤖')).toBe('क्या-है-ai');
    expect(slugify('क्या है')).toBe('क्या-है');
    expect(slugify('Café au lait!')).toBe('cafe-au-lait');
    expect(slugify('🤖🤖')).toBe('project');
  });
});
