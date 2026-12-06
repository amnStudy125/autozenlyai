import { Settings, StepError } from '@autozenly/core';
import { ENABLED_VISUALS, type PlanInput, plan } from '@autozenly/pipeline';
import { crossSiteError } from '../../../lib/live';
import { planContext } from '../../../lib/plan-context';
import { requireApiUser } from '../../../lib/session';
import { takePlanSlot } from '../../../lib/usage-guard';

function fail(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

/**
 * Runs the pipeline's real plan step with the offline stand-in, so the editor gets a
 * schema-validated storyboard without spending credits or needing keys.
 */
export async function POST(request: Request) {
  const crossSite = crossSiteError(request.headers);
  if (crossSite) {
    return Response.json({ error: { code: 'FORBIDDEN', message: crossSite } }, { status: 403 });
  }
  // Script writing can spend LLM credits, so only signed-in users on the allow-list may ask.
  const signedIn = await requireApiUser();
  if ('response' in signedIn) return signedIn.response;
  const { ctx, live } = planContext();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, 'BAD_REQUEST', 'Expected a JSON body.');
  }
  if (typeof body !== 'object' || body === null) {
    return fail(400, 'BAD_REQUEST', 'Expected a JSON object.');
  }
  const data = body as Record<string, unknown>;

  const mode = data.mode;
  if (mode !== 'topic' && mode !== 'notes') {
    return fail(400, 'BAD_REQUEST', 'mode must be "topic" or "notes".');
  }

  const settings = Settings.safeParse(data.settings);
  if (!settings.success) {
    const message = settings.error.issues
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    return fail(400, 'BAD_REQUEST', message);
  }

  const rawText = typeof data[mode] === 'string' ? (data[mode] as string).trim() : '';
  const min = mode === 'topic' ? 3 : 1;
  const max = mode === 'topic' ? 200 : 8000;
  if (rawText.length < min || rawText.length > max) {
    return fail(400, 'BAD_REQUEST', `${mode} must be ${min}–${max} characters.`);
  }

  const input: PlanInput =
    mode === 'topic' ? { mode: 'topic', topic: rawText } : { mode: 'notes', notes: rawText };

  // Live script writing spends LLM credits: counted per user per day (failed calls included).
  if (live) {
    const taken = await takePlanSlot('api/plan', signedIn.user.id);
    if ('response' in taken) return taken.response;
  }

  try {
    const storyboard = await plan(ctx, input, settings.data, {
      enabledVisuals: ENABLED_VISUALS,
    });
    return Response.json(storyboard);
  } catch (err) {
    if (err instanceof StepError) {
      const status = err.code === 'NEEDS_CLARIFICATION' || err.code === 'PLAN_REFUSED' ? 400 : 500;
      return fail(status, err.code, err.message);
    }
    console.error('[api] failed:', err);
    if (err instanceof TypeError && err.message === 'fetch failed') {
      return fail(
        502,
        'LLM_UNREACHABLE',
        'Could not reach the script-writing service. Check your internet connection and try again.',
      );
    }
    return fail(500, 'INTERNAL', 'Failed to plan the storyboard.');
  }
}
