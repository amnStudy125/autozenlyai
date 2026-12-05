import { type ImageGen, type ImageResult, StepError } from '@autozenly/core';
import { httpError } from './http';

const API = 'https://api.higgsfield.ai';

type RequestStatus = {
  status?: 'queued' | 'in_progress' | 'completed' | 'failed' | 'nsfw' | 'canceled' | string;
  request_id?: string;
  status_url?: string;
  images?: { url?: string }[];
  error?: string;
};

export type HiggsfieldOptions = {
  keyId: string;
  keySecret: string;
  /** Endpoint id from the Higgsfield docs, e.g. "z-image/turbo". */
  model?: string;
  /** Z-Image only: "1k" (default) or "2k". */
  resolution?: '1k' | '2k';
  pollMs?: number;
};

/** Sleeps, but wakes early (and throws) when the signal aborts. */
function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function formatOf(contentType: string | null, url: string): ImageResult['format'] {
  const t = contentType ?? '';
  if (t.includes('jpeg') || /\.jpe?g(\?|$)/i.test(url)) return 'jpg';
  if (t.includes('webp') || /\.webp(\?|$)/i.test(url)) return 'webp';
  return 'png';
}

/**
 * Higgsfield's image models through its REST API: submit, poll the request until it finishes,
 * then download the picture. Failed and moderated requests are not charged by Higgsfield.
 */
export class HiggsfieldImageGen implements ImageGen {
  readonly modelId: string;
  private readonly model: string;
  private readonly auth: string;
  private readonly resolution: '1k' | '2k';
  private readonly pollMs: number;

  constructor(opts: HiggsfieldOptions) {
    this.model = (opts.model ?? 'z-image/turbo').replace(/^\/+/, '');
    this.auth = `Key ${opts.keyId}:${opts.keySecret}`;
    this.resolution = opts.resolution ?? '1k';
    this.pollMs = opts.pollMs ?? 2_000;
    this.modelId = `higgsfield:${this.model}${this.isZImage ? `@${this.resolution}` : ''}`;
  }

  private get isZImage(): boolean {
    return this.model.startsWith('z-image');
  }

  /** Turns Higgsfield's documented error statuses into messages that say what to do. */
  private async fail(res: Response): Promise<never> {
    const body = (await res.text().catch(() => '')).slice(0, 200);
    if (res.status === 401) {
      throw new StepError(
        'HIGGSFIELD_HTTP_401',
        `Higgsfield rejected the API key (${body}). Check HF_API_KEY_ID and HF_API_KEY_SECRET in .env, or create a key at console.higgsfield.ai.`,
        false,
      );
    }
    if (res.status === 403) {
      throw new StepError(
        'HIGGSFIELD_HTTP_403',
        `Higgsfield says the API balance is too low (${body}). Add API credits at console.higgsfield.ai.`,
        false,
      );
    }
    if (res.status === 404) {
      throw new StepError(
        'HIGGSFIELD_HTTP_404',
        `Higgsfield doesn't know the model "${this.model}" for this account (${body}). Check HIGGSFIELD_IMAGE_MODEL in .env.`,
        false,
      );
    }
    // 423 (model temporarily blocked) clears up later, like 429 and 5xx.
    if (res.status === 423) {
      throw new StepError('HIGGSFIELD_HTTP_423', `Higgsfield model is busy: ${body}`, true);
    }
    throw await httpError('higgsfield', new Response(body, { status: res.status }));
  }

  async generate(
    prompt: string,
    opts: { aspectRatio: '9:16'; idempotencyKey?: string; signal?: AbortSignal },
  ): Promise<ImageResult> {
    const signal = opts.signal;
    const body: Record<string, unknown> = {
      prompt: prompt.slice(0, 800),
      aspect_ratio: opts.aspectRatio,
    };
    if (this.isZImage) body.resolution = this.resolution;

    const submit = await fetch(`${API}/${this.model}`, {
      method: 'POST',
      signal,
      headers: {
        authorization: this.auth,
        'content-type': 'application/json',
        ...(opts.idempotencyKey ? { 'idempotency-key': opts.idempotencyKey } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!submit.ok) await this.fail(submit);
    let req = (await submit.json()) as RequestStatus;
    const id = req.request_id;
    if (!id) throw new StepError('HIGGSFIELD_BAD_RESPONSE', 'no request_id in the reply', true);
    // Always poll our own API host, so the key is never sent anywhere else.
    const statusUrl = `${API}/requests/${encodeURIComponent(id)}/status`;

    while (req.status !== 'completed') {
      if (req.status === 'nsfw') {
        throw new StepError(
          'HIGGSFIELD_NSFW',
          "Higgsfield's moderation rejected this picture. Edit the scene's imagePrompt in storyboard.json.",
          false,
        );
      }
      if (req.status === 'failed') {
        throw new StepError(
          'HIGGSFIELD_FAILED',
          `generation failed: ${req.error ?? 'no reason given'}`,
          true,
        );
      }
      if (req.status === 'canceled') {
        throw new StepError('HIGGSFIELD_CANCELED', 'the request was canceled', false);
      }
      await wait(this.pollMs, signal);
      const res = await fetch(statusUrl, { signal, headers: { authorization: this.auth } });
      if (!res.ok) await this.fail(res);
      req = (await res.json()) as RequestStatus;
    }

    const url = req.images?.[0]?.url;
    if (!url || !/^https:\/\//.test(url)) {
      throw new StepError('HIGGSFIELD_BAD_RESPONSE', 'completed without an image URL', true);
    }
    // Output files are public CDN links; the API key is not sent with the download.
    const file = await fetch(url, { signal });
    if (!file.ok) throw await httpError('higgsfield-download', file);
    const image = new Uint8Array(await file.arrayBuffer());
    if (image.length === 0) throw new StepError('HIGGSFIELD_BAD_RESPONSE', 'empty image', true);
    return { image, format: formatOf(file.headers.get('content-type'), url) };
  }
}
