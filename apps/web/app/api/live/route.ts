import { liveStatus } from '../../../lib/live';
import { scriptWriter } from '../../../lib/plan-context';
import { requireApiUser } from '../../../lib/session';

/** Whether video runs are live, which services are on, and which keys are missing (names only). */
export async function GET() {
  const signedIn = await requireApiUser();
  if ('response' in signedIn) return signedIn.response;
  return Response.json(
    { ...liveStatus(), script: scriptWriter() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const dynamic = 'force-dynamic';
