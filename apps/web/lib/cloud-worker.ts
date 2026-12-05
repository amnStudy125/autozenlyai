import { getVercelOidcToken } from '@vercel/oidc';
import {
  type BaseExternalAccountClient,
  ExternalAccountClient,
  GoogleAuth,
} from 'google-auth-library';

/**
 * Starts the cloud video maker (a Cloud Run job) right after a video is queued. The job runs
 * the worker with AUTOZENLY_EXIT_WHEN_IDLE=1: it makes every waiting video and then stops, so
 * nothing runs, or costs, between videos.
 *
 * Settings (all optional; without AUTOZENLY_WORKER_JOB nothing is started, as before):
 * - AUTOZENLY_WORKER_JOB: projects/<project>/locations/<region>/jobs/<job>
 * - On Vercel, sign in with Vercel's own OIDC token (no key file). The Workload Identity
 *   provider must only accept tokens from this Vercel team and project (attribute condition).
 *   GCP_WORKLOAD_IDENTITY_PROVIDER: projects/<number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>
 *   GCP_SERVICE_ACCOUNT_EMAIL: the account allowed to start the job
 * - Elsewhere (a computer with `gcloud auth application-default login`), Google's default sign-in.
 */

const JOB_NAME =
  /^projects\/[a-z][a-z0-9-]{4,28}[a-z0-9]\/locations\/[a-z0-9-]+\/jobs\/[a-z][a-z0-9-]{0,62}$/;
const PROVIDER =
  /^projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/;
const EMAIL = /^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/;
const SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
const START_TIMEOUT_MS = 15_000;

type Env = Record<string, string | undefined>;

/** The Cloud Run job to start, or null when the cloud video maker isn't set up. */
export function workerJobName(env: Env = process.env): string | null {
  const name = env.AUTOZENLY_WORKER_JOB?.trim();
  if (!name) return null;
  if (!JOB_NAME.test(name)) {
    throw new Error(
      'AUTOZENLY_WORKER_JOB must look like projects/<project>/locations/<region>/jobs/<job>.',
    );
  }
  return name;
}

/**
 * Google Cloud sign-in for this server: with GCP_WORKLOAD_IDENTITY_PROVIDER and
 * GCP_SERVICE_ACCOUNT_EMAIL, Vercel's own OIDC token (from Vercel's runtime, never from the
 * incoming request) exchanged for that account; otherwise null, meaning Google's default sign-in.
 */
export function vercelAuthClient(
  env: Env = process.env,
  vercelToken: () => Promise<string> = getVercelOidcToken,
): BaseExternalAccountClient | null {
  const provider = env.GCP_WORKLOAD_IDENTITY_PROVIDER?.trim();
  const email = env.GCP_SERVICE_ACCOUNT_EMAIL?.trim();
  if (!provider && !email) return null;
  if (!provider || !PROVIDER.test(provider) || !email || !EMAIL.test(email)) {
    throw new Error(
      'Set both GCP_WORKLOAD_IDENTITY_PROVIDER and GCP_SERVICE_ACCOUNT_EMAIL correctly.',
    );
  }
  const client = ExternalAccountClient.fromJSON({
    type: 'external_account',
    audience: `//iam.googleapis.com/${provider}`,
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${email}:generateAccessToken`,
    subject_token_supplier: {
      getSubjectToken: async () => {
        const subject = await vercelToken().catch(() => '');
        if (!subject) {
          throw new Error('No Vercel OIDC token is available to sign in to Google Cloud.');
        }
        return subject;
      },
    },
    scopes: [SCOPE],
  });
  if (!client) throw new Error('Could not set up Google Cloud sign-in.');
  return client;
}

/** Gets an access token: Vercel OIDC when configured, otherwise Google's default sign-in. */
export async function accessToken(
  env: Env = process.env,
  vercelToken: () => Promise<string> = getVercelOidcToken,
): Promise<string> {
  const client = vercelAuthClient(env, vercelToken);
  const token = client
    ? (await client.getAccessToken()).token
    : await new GoogleAuth({ scopes: [SCOPE] }).getAccessToken();
  if (!token) throw new Error('Google Cloud sign-in returned no token.');
  return token;
}

/**
 * Starts one run of the Cloud Run job. Resolves once Google has accepted it (it doesn't wait
 * for the video). Throws with a short reason if it can't be started.
 */
export async function startWorkerJob(
  name: string,
  deps: { token?: () => Promise<string>; fetchFn?: typeof fetch } = {},
): Promise<void> {
  const token = await (deps.token ?? (() => accessToken()))();
  const fetchFn = deps.fetchFn ?? fetch;
  const res = await fetchFn(`https://run.googleapis.com/v2/${name}:run`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(START_TIMEOUT_MS),
  });
  if (!res.ok) {
    let reason = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { error?: { message?: unknown } };
      if (typeof body.error?.message === 'string')
        reason += `: ${body.error.message.slice(0, 200)}`;
    } catch {
      // Keep just the status.
    }
    throw new Error(`Cloud Run refused to start the video maker (${reason}).`);
  }
}
