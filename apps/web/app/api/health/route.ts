/** Liveness/readiness probe endpoint for GCP Cloud Run. */
export async function GET() {
  return Response.json(
    { ok: true, service: 'autozenly-web', time: new Date().toISOString() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
