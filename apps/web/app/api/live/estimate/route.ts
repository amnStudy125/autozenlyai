import { Storyboard } from '@autozenly/pipeline';
import {
  capError,
  crossSiteError,
  estimateRun,
  estimateText,
  liveStatus,
} from '../../../../lib/live';
import { requireApiUser } from '../../../../lib/session';

/** The server's estimate for a storyboard, so the editor shows exactly what POST will check. */
export async function POST(req: Request) {
  const crossSite = crossSiteError(req.headers);
  if (crossSite) {
    return Response.json({ error: { code: 'FORBIDDEN', message: crossSite } }, { status: 403 });
  }
  const signedIn = await requireApiUser();
  if ('response' in signedIn) return signedIn.response;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json(
      { error: { code: 'BAD_REQUEST', message: 'Body must be JSON.' } },
      { status: 400 },
    );
  }
  const sb = Storyboard.safeParse((body as { storyboard?: unknown } | null)?.storyboard);
  if (!sb.success) {
    return Response.json(
      { error: { code: 'BAD_REQUEST', message: 'storyboard is not valid.' } },
      { status: 400 },
    );
  }
  const status = liveStatus();
  const estimate = estimateRun(sb.data, status);
  return Response.json(
    {
      live: status.live,
      estimate,
      text: estimateText(estimate, status),
      overLimit: capError(estimate, status),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const dynamic = 'force-dynamic';
