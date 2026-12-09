import type { Storyboard } from '@autozenly/pipeline';
import { voiceText } from '@autozenly/pipeline';

/**
 * Live mode: video runs use the real voice, timing and picture APIs instead of stand-ins.
 * It is on only when AUTOZENLY_LIVE=1 AND the required keys are in .env. Key values are
 * never read out or returned, only whether each one is present.
 */

const DEFAULT_MAX_VOICE_CHARS = 1500;
/** ElevenLabs bills Flash/Turbo models at about half a credit per character. */
const HALF_RATE_MODELS = /flash|turbo/i;
const DEFAULT_ELEVEN_MODEL = 'eleven_flash_v2_5';

type Env = Record<string, string | undefined>;

function has(name: string, env: Env): boolean {
  return Boolean(env[name]?.trim());
}

export type LiveStatus = {
  /** True when runs will use the real APIs. */
  live: boolean;
  /** AUTOZENLY_LIVE=1 is set. */
  requested: boolean;
  services: { voice: boolean; timing: boolean; pictures: boolean };
  /** Keys that must be added before live mode can turn on (names only). */
  missing: string[];
  maxVoiceChars: number;
  voiceModel: string;
  /**
   * Who speaks a live run: the free Kokoro voice (local runs, the CLI default) or ElevenLabs
   * (the cloud worker, or AUTOZENLY_VOICE_PROVIDER=elevenlabs).
   */
  voiceProvider: 'kokoro' | 'elevenlabs';
};

/** Mirrors the CLI: an explicit setting wins; hosted runs go to the worker, which uses ElevenLabs. */
export function voiceProvider(env: Env): 'kokoro' | 'elevenlabs' {
  const named = env.AUTOZENLY_VOICE_PROVIDER?.trim().toLowerCase();
  if (named === 'kokoro' || named === 'elevenlabs') return named;
  const hosted = Boolean(env.VERCEL) || env.AUTOZENLY_RUNNER?.trim().toLowerCase() === 'worker';
  return hosted ? 'elevenlabs' : 'kokoro';
}

export function liveStatus(env: Env = process.env): LiveStatus {
  const requested = env.AUTOZENLY_LIVE === '1';
  const voice = has('ELEVENLABS_API_KEY', env);
  const timing = has('DEEPGRAM_API_KEY', env);
  const pictures =
    env.IMAGE_PROVIDER?.trim().toLowerCase() !== 'none' &&
    has('HF_API_KEY_ID', env) &&
    has('HF_API_KEY_SECRET', env);
  // The CLI's live run needs both; it stops before spending anything if either is missing.
  const missing = [!voice && 'ELEVENLABS_API_KEY', !timing && 'DEEPGRAM_API_KEY'].filter(
    (k): k is string => Boolean(k),
  );
  const cap = Number(env.AUTOZENLY_MAX_VOICE_CHARS);
  return {
    live: requested && missing.length === 0,
    requested,
    services: { voice, timing, pictures },
    missing,
    maxVoiceChars: Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : DEFAULT_MAX_VOICE_CHARS,
    voiceModel: env.ELEVENLABS_MODEL?.trim() || DEFAULT_ELEVEN_MODEL,
    voiceProvider: voiceProvider(env),
  };
}

export type RunEstimate = {
  /** Characters of narration sent to ElevenLabs. */
  voiceChars: number;
  /** Approximate ElevenLabs credits. */
  voiceCredits: number;
  /** Approximate seconds of audio sent to Deepgram. */
  timingSeconds: number;
  /** Pictures requested from Higgsfield (0 when pictures are off). */
  pictures: number;
};

/** Rough cost of one video run, from the storyboard the user is about to generate. */
export function estimateRun(storyboard: Storyboard, status: LiveStatus): RunEstimate {
  // Count the text actually sent to ElevenLabs (normalised for speech), not the raw narration.
  const voiceChars = storyboard.scenes.reduce((n, s) => n + voiceText(s).length, 0);
  const rate = HALF_RATE_MODELS.test(status.voiceModel) ? 0.5 : 1;
  const timingSeconds = Math.round(
    storyboard.scenes.reduce((n, s) => n + (s.estDurationSec ?? 0), 0),
  );
  return {
    voiceChars,
    voiceCredits: Math.ceil(voiceChars * rate),
    timingSeconds,
    // Live web runs turn pictures off until they have their own cap (see jobs.ts).
    pictures: 0,
  };
}

/** Message when a run would exceed the per-video cap, or null when it fits. */
export function capError(estimate: RunEstimate, status: LiveStatus): string | null {
  if (!status.live || estimate.voiceChars <= status.maxVoiceChars) return null;
  return `This video has ${estimate.voiceChars} characters of narration, over the live limit of ${status.maxVoiceChars}. Shorten the script or raise AUTOZENLY_MAX_VOICE_CHARS.`;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/** One line for the editor: what a live run will spend, and whether it is over the cap. */
export function estimateText(estimate: RunEstimate, status: LiveStatus): string {
  const parts = [
    status.voiceProvider === 'kokoro'
      ? `the free Kokoro voice, no voice credits (${estimate.voiceChars} characters)`
      : `about ${estimate.voiceCredits} ElevenLabs credits (${estimate.voiceChars} characters)`,
  ];
  if (status.services.timing) parts.push(`about ${estimate.timingSeconds} s of Deepgram`);
  const over =
    estimate.voiceChars > status.maxVoiceChars
      ? ` Over the ${status.maxVoiceChars}-character limit.`
      : '';
  return `Live run: ${parts.join(', ')}. Pictures are off for live runs.${over}`;
}

/**
 * True when the Origin is this machine (loopback) or the same site the request was sent to
 * (its Host header), such as the deployed site calling its own API. A browser always sends the
 * real Host of the site being called, so a page on another site can't match it.
 */
function isAllowedOrigin(origin: string, host: string | null): boolean {
  try {
    const url = new URL(origin);
    if (LOCAL_HOSTS.has(url.hostname.toLowerCase())) return true;
    return !!host && url.host.toLowerCase() === host.trim().toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Blocks cross-site requests (CSRF) to the app's POST routes. A web page Aman visits
 * could otherwise POST to the app with Content-Type text/plain, which skips the CORS
 * preflight. Requires a JSON content type, and refuses an Origin that is neither loopback nor
 * this site, or a cross-site Sec-Fetch-Site. Returns an error message, or null when the request is allowed.
 */
export function crossSiteError(headers: Headers): string | null {
  const type = (headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') return 'Content-Type must be application/json.';
  const origin = headers.get('origin');
  if (origin && !isAllowedOrigin(origin, headers.get('host')))
    return 'Requests from other sites are not allowed.';
  const site = headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') {
    return 'Requests from other sites are not allowed.';
  }
  return null;
}
