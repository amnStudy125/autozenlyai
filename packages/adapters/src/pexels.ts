import { type ImageGen, type ImageResult, StepError } from '@autozenly/core';
import { httpError } from './http';

const API = 'https://api.pexels.com/v1/search';
/** Photo files are only fetched from Pexels' own image host, over https. */
const IMAGE_HOST = 'images.pexels.com';
/** Biggest photo file accepted (portrait-sized Pexels files are well under 1 MB). */
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

/** True for an https URL on images.pexels.com. */
export function isPexelsImageUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === IMAGE_HOST;
  } catch {
    return false;
  }
}

function tooBig(id: number): StepError {
  return new StepError('PEXELS_TOO_BIG', `Pexels photo ${id} is over 15 MB`, false);
}

type PexelsPhoto = {
  id: number;
  url: string;
  photographer: string;
  photographer_url?: string;
  width: number;
  height: number;
  src: { portrait?: string; large2x?: string; large?: string; original?: string };
};

export type PexelsOptions = {
  /** PEXELS_API_KEY from .env (free; photos are free for commercial use). Never logged. */
  apiKey: string;
  /** Test hook. */
  fetchFn?: typeof fetch;
};

/**
 * Stock photos from Pexels, searched by a few keywords. Takes the first portrait photo (else
 * the first result), downloads its portrait-sized file and returns the photographer credit.
 * The pipeline caches each scene's photo in the project, so a rerun doesn't search again.
 */
export class PexelsStock implements ImageGen {
  readonly modelId = 'pexels';
  readonly kind = 'stock' as const;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: PexelsOptions) {
    this.fetchFn = opts.fetchFn ?? fetch;
  }

  async generate(
    query: string,
    opts: { aspectRatio?: '9:16'; idempotencyKey?: string; signal?: AbortSignal } = {},
  ): Promise<ImageResult> {
    const q = query.trim().slice(0, 100) || 'nature';
    const url = `${API}?${new URLSearchParams({ query: q, orientation: 'portrait', per_page: '5' })}`;
    const res = await this.fetchFn(url, {
      headers: { Authorization: this.opts.apiKey },
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    if (!res.ok) throw await httpError('pexels', res);
    const data = (await res.json()) as { photos?: PexelsPhoto[] };
    const photos = data.photos ?? [];
    const photo = photos.find((p) => p.height > p.width) ?? photos[0];
    if (!photo) throw new StepError('PEXELS_NO_RESULTS', `no Pexels photo for "${q}"`, false);
    const src = photo.src.portrait ?? photo.src.large2x ?? photo.src.large ?? photo.src.original;
    if (!src) throw new StepError('PEXELS_NO_FILE', `Pexels photo ${photo.id} has no file`, false);
    if (!isPexelsImageUrl(src)) {
      throw new StepError(
        'PEXELS_BAD_URL',
        `Pexels photo ${photo.id} is not on ${IMAGE_HOST}`,
        false,
      );
    }
    const file = await this.fetchFn(src, opts.signal ? { signal: opts.signal } : {});
    if (!file.ok) throw await httpError('pexels', file);
    if (Number(file.headers.get('content-length') ?? 0) > MAX_PHOTO_BYTES) throw tooBig(photo.id);
    const image = new Uint8Array(await file.arrayBuffer());
    if (image.byteLength > MAX_PHOTO_BYTES) throw tooBig(photo.id);
    const type = file.headers.get('content-type') ?? '';
    const format: ImageResult['format'] = type.includes('png')
      ? 'png'
      : type.includes('webp')
        ? 'webp'
        : 'jpg';
    return {
      image,
      format,
      credit: {
        source: 'Pexels',
        photographer: photo.photographer,
        ...(photo.photographer_url ? { photographerUrl: photo.photographer_url } : {}),
        url: photo.url,
      },
    };
  }
}
