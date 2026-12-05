import { isValidEmail, saveWaitlistEmail } from '../../../lib/waitlist';

function fail(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

/** Saves a beta waitlist email to the local waitlist file (deduplicated). */
export async function POST(request: Request) {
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
  const rawEmail = typeof data.email === 'string' ? data.email : '';
  if (!isValidEmail(rawEmail)) {
    return fail(400, 'INVALID_EMAIL', 'Please enter a valid email address.');
  }
  const source =
    typeof data.source === 'string' && data.source.trim() ? data.source.trim() : 'homepage';

  try {
    const result = saveWaitlistEmail(rawEmail, source);
    return Response.json(
      { ok: true, alreadyJoined: result.alreadyJoined },
      { status: result.alreadyJoined ? 200 : 201 },
    );
  } catch (err) {
    console.error('[api/waitlist] failed to save email:', err);
    return fail(500, 'INTERNAL', 'Could not save your email. Please try again.');
  }
}
