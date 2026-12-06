import { StepError } from '@autozenly/core';
import { ENABLED_VISUALS, revise, Storyboard } from '@autozenly/pipeline';
import { crossSiteError } from '../../../lib/live';
import { planContext } from '../../../lib/plan-context';
import { requireApiUser } from '../../../lib/session';
import { takePlanSlot } from '../../../lib/usage-guard';

function fail(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

const MAX_INSTRUCTION = 500;

/**
 * Applies a conversational revision instruction in patch mode using the offline stand-in,
 * returning the summary, patch, and validated updated storyboard without spending credits.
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
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return fail(400, 'BAD_REQUEST', 'Expected a JSON object.');
  }
  const data = body as Record<string, unknown>;

  const instruction = typeof data.instruction === 'string' ? data.instruction.trim() : '';
  if (instruction.length < 2 || instruction.length > MAX_INSTRUCTION) {
    return fail(400, 'BAD_REQUEST', `instruction must be 2–${MAX_INSTRUCTION} characters.`);
  }

  const parsed = Storyboard.safeParse(data.storyboard);
  if (!parsed.success) {
    const message = parsed.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    return fail(400, 'BAD_REQUEST', `storyboard is not valid:\n${message}`);
  }

  // Live script writing spends LLM credits: counted per user per day (failed calls included).
  if (live) {
    const taken = await takePlanSlot('api/revise', signedIn.user.id);
    if ('response' in taken) return taken.response;
  }

  try {
    const result = await revise(ctx, parsed.data, instruction, {
      enabledVisuals: ENABLED_VISUALS,
    });
    return Response.json(result);
  } catch (err) {
    if (err instanceof StepError) {
      return fail(422, err.code, err.message);
    }
    console.error('[api] failed:', err);
    if (err instanceof TypeError && err.message === 'fetch failed') {
      return fail(
        502,
        'LLM_UNREACHABLE',
        'Could not reach the script-writing service. Check your internet connection and try again.',
      );
    }
    return fail(500, 'INTERNAL', 'Failed to apply revision.');
  }
}
