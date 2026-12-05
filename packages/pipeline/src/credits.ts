import type { Context } from '@autozenly/core';
import type { ProjectState } from './project';
import { withTimeout } from './retry';

/** Warn when a run would leave less than this share of the plan's characters. */
export const LOW_CREDIT_SHARE = 0.1;
const CHECK_TIMEOUT_MS = 15_000;

export const USAGE_LOG = 'logs/usage.jsonl';

export type CreditCheck = {
  /** Characters left before this run. */
  left: number;
  limit: number;
  /** Characters this run will send. */
  needed: number;
  resetsAt?: string;
  warning?: string;
};

const n = (x: number) => Math.round(x).toLocaleString('en-US');

function resetNote(resetsAt?: string): string {
  return resetsAt ? ` (resets ${resetsAt.slice(0, 10)})` : '';
}

/**
 * Asks the voice provider how many characters are left, before any are spent. It only warns:
 * scenes voiced before the credits run out stay cached, so nothing is wasted if a run stops.
 * A provider that can't say, or a failed check, returns null and the run goes on.
 */
export async function checkVoiceCredits(ctx: Context, needed: number): Promise<CreditCheck | null> {
  const credits = ctx.tts.credits?.bind(ctx.tts);
  if (!credits || needed <= 0) return null;
  let plan: Awaited<ReturnType<typeof credits>>;
  try {
    plan = await withTimeout((signal) => credits(signal), CHECK_TIMEOUT_MS, 'CREDITS_TIMEOUT');
  } catch (err) {
    ctx.log.warn({ step: 'voice', err: String(err) }, 'voice credit check failed');
    return null;
  }
  if (!plan) return null;
  const left = Math.max(0, plan.limit - plan.used);
  const reset = resetNote(plan.resetsAt);
  let warning: string | undefined;
  if (left < needed) {
    warning = `not enough voice credits: this run needs about ${n(needed)} characters and ${n(left)} are left${reset}; voicing may stop part way`;
  } else if (left - needed < plan.limit * LOW_CREDIT_SHARE) {
    warning = `low voice credits: about ${n(left - needed)} of ${n(plan.limit)} characters left after this run${reset}`;
  }
  return {
    left,
    limit: plan.limit,
    needed,
    ...(plan.resetsAt ? { resetsAt: plan.resetsAt } : {}),
    ...(warning ? { warning } : {}),
  };
}

export function creditLine(c: CreditCheck): string {
  return `voice credits: ${n(c.left)} of ${n(c.limit)} characters left; this run needs about ${n(c.needed)}`;
}

export type Usage = ProjectState['usage'];

/** What a run used: the change in the project's running totals. */
export function usageDelta(before: Usage, after: Usage): Usage {
  return {
    llmCalls: after.llmCalls - before.llmCalls,
    ttsChars: after.ttsChars - before.ttsChars,
    sttSec: +(after.sttSec - before.sttSec).toFixed(1),
    images: after.images - before.images,
  };
}

export function isEmpty(u: Usage): boolean {
  return !u.llmCalls && !u.ttsChars && !u.sttSec && !u.images;
}

/** "1 planner call, 450 voice characters, 22.0 s transcribed, 6 pictures" (zero parts left out). */
export function usageLine(u: Usage): string {
  const parts = [
    u.llmCalls ? `${u.llmCalls} planner call${u.llmCalls === 1 ? '' : 's'}` : '',
    u.ttsChars ? `${n(u.ttsChars)} voice characters` : '',
    u.sttSec ? `${u.sttSec.toFixed(1)} s transcribed` : '',
    u.images ? `${u.images} picture${u.images === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'no paid calls';
}

export type UsageEntry = {
  at: string;
  slug: string;
  outcome: 'done' | 'failed';
  used: Usage;
  voiceCredits?: { leftBefore: number; limit: number; resetsAt?: string };
};

/** Appends one line per run to logs/usage.jsonl in the project folder. */
export async function appendUsage(ctx: Context, entry: UsageEntry): Promise<void> {
  const prev = await ctx.storage.get(USAGE_LOG);
  const text = `${prev ? new TextDecoder().decode(prev) : ''}${JSON.stringify(entry)}\n`;
  await ctx.storage.put(USAGE_LOG, new TextEncoder().encode(text), 'application/x-ndjson');
}
