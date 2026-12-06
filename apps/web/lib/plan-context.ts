import { GeminiLLM, OpenRouterLLM } from '@autozenly/adapters/llm';
import type { Context, LLM } from '@autozenly/core';
import { offlineContext } from './offline-context';

type Env = Record<string, string | undefined>;

/** Same default as the CLI (apps/cli/src/env.ts). */
const DEFAULT_OPENROUTER_MODEL = 'anthropic/claude-sonnet-5.5';
const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

export type ScriptWriter = { provider: 'openrouter' | 'gemini'; model: string };

/**
 * Which real model writes scripts, or null for the offline stand-in. On only with
 * AUTOZENLY_LIVE=1 and an LLM key. Mirrors the CLI: LLM_PROVIDER picks, otherwise an
 * OpenRouter key wins over a Gemini key. Never returns key values.
 */
export function scriptWriter(env: Env = process.env): ScriptWriter | null {
  if (env.AUTOZENLY_LIVE !== '1') return null;
  const named = env.LLM_PROVIDER?.trim().toLowerCase();
  const openrouter = Boolean(env.OPENROUTER_API_KEY?.trim());
  const gemini = Boolean(env.GEMINI_API_KEY?.trim());
  if ((named === 'openrouter' || (!named && openrouter)) && openrouter) {
    return { provider: 'openrouter', model: env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL };
  }
  if ((named === 'gemini' || !named) && gemini) {
    return { provider: 'gemini', model: env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL };
  }
  return null;
}

function realLLM(writer: ScriptWriter, env: Env): LLM {
  return writer.provider === 'openrouter'
    ? new OpenRouterLLM({ apiKey: env.OPENROUTER_API_KEY ?? '', model: writer.model })
    : new GeminiLLM({ apiKey: env.GEMINI_API_KEY ?? '', model: writer.model });
}

/** Context for the plan and revise steps: a real LLM in live mode, otherwise offline. */
export function planContext(env: Env = process.env): { ctx: Context; live: boolean } {
  const base = offlineContext();
  const writer = scriptWriter(env);
  return writer
    ? { ctx: { ...base, llm: realLLM(writer, env) }, live: true }
    : { ctx: base, live: false };
}
