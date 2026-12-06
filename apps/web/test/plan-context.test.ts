import { describe, expect, it } from 'vitest';
import { planContext, scriptWriter } from '../lib/plan-context';

describe('scriptWriter', () => {
  it('stays offline unless AUTOZENLY_LIVE=1 and an LLM key is set', () => {
    expect(scriptWriter({})).toBeNull();
    expect(scriptWriter({ OPENROUTER_API_KEY: 'k' })).toBeNull();
    expect(scriptWriter({ AUTOZENLY_LIVE: '1' })).toBeNull();
  });

  it('prefers OpenRouter, honours LLM_PROVIDER and model overrides', () => {
    expect(
      scriptWriter({ AUTOZENLY_LIVE: '1', OPENROUTER_API_KEY: 'k', GEMINI_API_KEY: 'g' }),
    ).toEqual({
      provider: 'openrouter',
      model: 'anthropic/claude-sonnet-5.5',
    });
    expect(
      scriptWriter({
        AUTOZENLY_LIVE: '1',
        LLM_PROVIDER: 'gemini',
        OPENROUTER_API_KEY: 'k',
        GEMINI_API_KEY: 'g',
        GEMINI_MODEL: 'm',
      }),
    ).toEqual({ provider: 'gemini', model: 'm' });
    expect(
      scriptWriter({ AUTOZENLY_LIVE: '1', LLM_PROVIDER: 'gemini', OPENROUTER_API_KEY: 'k' }),
    ).toBeNull();
  });

  it('never exposes key values', () => {
    const w = scriptWriter({ AUTOZENLY_LIVE: '1', OPENROUTER_API_KEY: 'secret-key' });
    expect(JSON.stringify(w)).not.toContain('secret');
  });
});

describe('planContext', () => {
  it('uses the offline stand-in without live mode, a real model with it', () => {
    expect(planContext({}).live).toBe(false);
    const live = planContext({ AUTOZENLY_LIVE: '1', OPENROUTER_API_KEY: 'k' });
    expect(live.live).toBe(true);
    expect(live.ctx.llm.modelId).toBe('openrouter:anthropic/claude-sonnet-5.5');
  });
});
