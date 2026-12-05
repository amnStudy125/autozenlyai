import { liveStatus } from '../../../lib/live';
import { scriptWriter } from '../../../lib/plan-context';

/** Whether video runs are live, which services are on, and which keys are missing (names only). */
export function GET() {
  return Response.json(
    { ...liveStatus(), script: scriptWriter() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const dynamic = 'force-dynamic';
