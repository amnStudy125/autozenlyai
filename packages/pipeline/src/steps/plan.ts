import {
  type Context,
  estimatedDurationSec,
  LLMOutputError,
  SceneFields,
  type Settings,
  StepError,
  Storyboard,
} from '@autozenly/core';
import { z } from 'zod';
import { type PlanInput, planPrompt, repairPrompt, resizePrompt } from '../prompts';
import { withRetry, withTimeout } from '../retry';
import { resolveStyle } from '../style';
import { mapVisual, RawVisual } from '../visual-map';

/**
 * Scenes are parsed loosely first: a visual may give a free-text type or only a description,
 * which mapVisuals turns into one of the 12 components. The full rules run after mapping.
 */
const RawScene = SceneFields.extend({ visual: RawVisual });
const Draft = z.object({
  status: z.literal('ok'),
  title: z.string().max(100),
  scenes: z.array(RawScene).min(5).max(12),
  /** Only asked for with "Let AI choose"; checked against the built styles afterwards. */
  style: z.string().optional(),
});
type Draft = z.infer<typeof Draft>;

/**
 * What the LLM returns; settings are attached afterwards. Gibberish or unclear topics come back
 * as needs_clarification, harmful ones as refused, before any voice credits are spent.
 */
export const PlanOutput = z.discriminatedUnion('status', [
  Draft,
  z.object({ status: z.literal('needs_clarification'), reason: z.string() }),
  z.object({ status: z.literal('refused'), reason: z.string() }),
]);
export type PlanOutput = z.infer<typeof PlanOutput>;

const RETRY_DELAYS = [2_000, 8_000, 30_000];
const TIMEOUT_MS = 60_000;

/** Maps every scene's visual onto an enabled component, logging the ones that changed. */
type MappedDraft = Omit<Draft, 'scenes'> & { scenes: Storyboard['scenes'] };
type Planned = MappedDraft | Exclude<PlanOutput, Draft>;

function mapVisuals(ctx: Context, draft: Draft, enabled: readonly string[]): MappedDraft {
  return {
    ...draft,
    scenes: draft.scenes.map((s) => {
      const { visual, from } = mapVisual(s.visual, s, enabled);
      if (from !== undefined) {
        ctx.log.info({ step: 'plan', scene: s.id, from, to: visual.type }, 'mapped visual');
      }
      return { ...s, visual };
    }),
  };
}

export async function plan(
  ctx: Context,
  input: PlanInput,
  settings: Settings,
  opts: { enabledVisuals: readonly string[]; temperature?: number },
): Promise<Storyboard> {
  const base = planPrompt(input, settings);
  const call = async (prompt = base): Promise<Planned> => {
    const out = await withRetry(
      () =>
        withTimeout(
          (signal) =>
            ctx.llm.generateJSON(prompt, PlanOutput, {
              temperature: opts.temperature ?? 0.7,
              signal,
            }),
          TIMEOUT_MS,
          'PLAN_TIMEOUT',
        ),
      RETRY_DELAYS,
      (err, attempt) => ctx.log.warn({ step: 'plan', attempt, err: String(err) }, 'retrying'),
    );
    if (out.status !== 'ok') return out;
    // Whole-storyboard rules (hook first, closing last, unique ids) go through the same repair loop.
    const draft = mapVisuals(ctx, out, opts.enabledVisuals);
    const check = Storyboard.safeParse(toStoryboard(draft, settings));
    if (!check.success) throw new LLMOutputError(JSON.stringify(out), formatZodIssues(check.error));
    return draft;
  };

  // Validate → one repair with the error paths → one fresh retry → fail.
  let out: Planned;
  try {
    out = await call();
  } catch (err) {
    if (!(err instanceof LLMOutputError)) throw err;
    ctx.log.warn({ step: 'plan', issues: err.issues }, 'invalid storyboard, repairing');
    try {
      out = await call(repairPrompt(base, err.raw, err.issues));
    } catch (err2) {
      if (!(err2 instanceof LLMOutputError)) throw err2;
      try {
        out = await call();
      } catch (err3) {
        if (err3 instanceof LLMOutputError) {
          throw new StepError('PLAN_INVALID', err3.issues, false);
        }
        throw err3;
      }
    }
  }

  if (out.status === 'needs_clarification') {
    throw new StepError('NEEDS_CLARIFICATION', out.reason, false);
  }
  if (out.status === 'refused') throw new StepError('PLAN_REFUSED', out.reason, false);
  let draft = out;

  // Duration fit: one resize call if outside ±15% of the target.
  const est = estimatedDurationSec(draft);
  const delta = settings.lengthSec - est;
  if (Math.abs(delta) > settings.lengthSec * 0.15) {
    ctx.log.info({ step: 'plan', estSec: est, target: settings.lengthSec }, 'resizing storyboard');
    try {
      const resized = await call(resizePrompt(base, draft, delta));
      if (resized.status === 'ok') draft = resized;
    } catch (err) {
      ctx.log.warn({ step: 'plan', err: String(err) }, 'resize failed, keeping first draft');
    }
  }

  // "Let AI choose": the planner's style if it named a built one, else a keyword pick (free).
  const final: Settings = settings.styleAuto
    ? {
        ...settings,
        templateId: resolveStyle(
          draft.style ?? out.style,
          `${input.mode === 'topic' ? input.topic : input.notes} ${draft.title}`,
        ),
      }
    : settings;
  const result = Storyboard.safeParse(toStoryboard(draft, final));
  if (!result.success) throw new StepError('PLAN_INVALID', formatZodIssues(result.error), false);
  return result.data;
}

function toStoryboard(draft: MappedDraft, settings: Settings) {
  const { status: _status, style: _style, ...rest } = draft;
  return { ...rest, settings, captionOverrides: [] };
}

/** "scenes.4.role: the last scene must be closing" style lines for logs and repair prompts. */
function formatZodIssues(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
}
