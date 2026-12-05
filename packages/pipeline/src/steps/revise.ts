import {
  type Context,
  LLMOutputError,
  SceneFields,
  Settings,
  StepError,
  Storyboard,
} from '@autozenly/core';
import { z } from 'zod';
import { repairPrompt, revisionPrompt } from '../prompts';
import { withRetry, withTimeout } from '../retry';
import { mapVisual, RawVisual } from '../visual-map';

const RawScene = SceneFields.extend({ visual: RawVisual });

export const RevisionPatch = z.object({
  title: z.string().trim().min(1).max(100).optional(),
  upsert: z.array(RawScene).default([]),
  delete: z.array(z.string().min(1)).default([]),
  order: z.array(z.string().min(1)).optional(),
  settings: Settings.partial().optional(),
});
export type RevisionPatch = z.infer<typeof RevisionPatch>;

export const RevisionOutput = z.object({
  summary: z.string().trim().min(1).max(300),
  patch: RevisionPatch,
});
export type RevisionOutput = z.infer<typeof RevisionOutput>;

export interface ReviseResult {
  summary: string;
  patch: RevisionPatch;
  storyboard: Storyboard;
}

const RETRY_DELAYS = [2_000, 8_000, 30_000];
const TIMEOUT_MS = 60_000;

function formatZodIssues(err: z.ZodError): string {
  return err.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
}

/**
 * Applies a revision patch to an existing storyboard and validates the merged result against the
 * full Storyboard schema. Throws LLMOutputError if the merged storyboard is invalid.
 */
export function applyRevisionPatch(
  current: Storyboard,
  patch: RevisionPatch,
  enabledVisuals: readonly string[],
  log?: Context['log'],
): Storyboard {
  const deleted = new Set(patch.delete);
  const byId = new Map<string, Storyboard['scenes'][number]>();
  const baseOrder: string[] = [];

  for (const scene of current.scenes) {
    if (deleted.has(scene.id)) continue;
    byId.set(scene.id, scene);
    baseOrder.push(scene.id);
  }

  for (const raw of patch.upsert) {
    if (deleted.has(raw.id)) continue;
    const { visual, from } = mapVisual(raw.visual, raw, enabledVisuals);
    if (from !== undefined && log) {
      log.info({ step: 'revise', scene: raw.id, from, to: visual.type }, 'mapped visual');
    }
    const mapped = { ...raw, visual };
    if (!byId.has(mapped.id)) baseOrder.push(mapped.id);
    byId.set(mapped.id, mapped);
  }

  let orderedIds: string[];
  if (patch.order && patch.order.length > 0) {
    const seen = new Set<string>();
    orderedIds = [];
    for (const id of patch.order) {
      if (byId.has(id) && !seen.has(id)) {
        seen.add(id);
        orderedIds.push(id);
      }
    }
    for (const id of baseOrder) {
      if (!seen.has(id)) orderedIds.push(id);
    }
  } else {
    orderedIds = baseOrder;
  }

  const scenes = orderedIds
    .map((id) => byId.get(id))
    .filter((s): s is Storyboard['scenes'][number] => s !== undefined);

  const merged = {
    ...current,
    title: patch.title ?? current.title,
    settings: patch.settings ? { ...current.settings, ...patch.settings } : current.settings,
    scenes,
  };

  const check = Storyboard.safeParse(merged);
  if (!check.success) {
    throw new LLMOutputError(JSON.stringify(patch), formatZodIssues(check.error));
  }
  return check.data;
}

/** Runs the plan step's conversational revision mode (patch mode) with repair/retry. */
export async function revise(
  ctx: Context,
  current: Storyboard,
  instruction: string,
  opts: { enabledVisuals: readonly string[]; temperature?: number },
): Promise<ReviseResult> {
  const base = revisionPrompt(current, instruction);
  const call = async (prompt = base): Promise<ReviseResult> => {
    const out = await withRetry(
      () =>
        withTimeout(
          (signal) =>
            ctx.llm.generateJSON(prompt, RevisionOutput, {
              temperature: opts.temperature ?? 0.4,
              signal,
            }),
          TIMEOUT_MS,
          'REVISION_TIMEOUT',
        ),
      RETRY_DELAYS,
      (err, attempt) => ctx.log.warn({ step: 'revise', attempt, err: String(err) }, 'retrying'),
    );
    const storyboard = applyRevisionPatch(current, out.patch, opts.enabledVisuals, ctx.log);
    return { summary: out.summary, patch: out.patch, storyboard };
  };

  try {
    return await call();
  } catch (err) {
    if (!(err instanceof LLMOutputError)) throw err;
    ctx.log.warn({ step: 'revise', issues: err.issues }, 'invalid revision patch, repairing');
    try {
      return await call(repairPrompt(base, err.raw, err.issues));
    } catch (err2) {
      if (!(err2 instanceof LLMOutputError)) throw err2;
      try {
        return await call();
      } catch (err3) {
        if (err3 instanceof LLMOutputError) {
          throw new StepError('REVISION_INVALID', err3.issues, false);
        }
        throw err3;
      }
    }
  }
}
