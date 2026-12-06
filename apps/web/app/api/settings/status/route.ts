import { requireApiUser } from '../../../../lib/session';

/** Reports whether local API keys are present (booleans only; never returns key values). */
export async function GET() {
  const signedIn = await requireApiUser();
  if ('response' in signedIn) return signedIn.response;
  const has = (name: string) => Boolean(process.env[name]?.trim());
  return Response.json(
    {
      mode: 'offline',
      keys: {
        openrouter: has('OPENROUTER_API_KEY'),
        gemini: has('GEMINI_API_KEY'),
        elevenlabs: has('ELEVENLABS_API_KEY'),
        deepgram: has('DEEPGRAM_API_KEY'),
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
