import {
  bytesHash,
  type Context,
  contentHash,
  type ImageGen,
  type Scene,
  StepError,
} from '@autozenly/core';
import { checkImage } from '../image-check';
import { withRetry, withTimeout } from '../retry';

/** Bump when the way prompts are built changes, so old pictures are remade. */
const IMAGE_PROMPT_VERSION = 'img-v1';
const RETRY_DELAYS = [5_000, 20_000];
/** Generation is queued on the provider's side; polling happens inside the adapter. */
const TIMEOUT_MS = 180_000;
/** The style every background shares, so a video looks like one piece. */
const STYLE =
  'Vertical 9:16 background for a short explainer video. Photorealistic or clean editorial illustration, soft natural light, uncluttered composition with calm space in the middle. No text, letters, logos, watermarks or captions in the image.';

const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const;

export type ImageMeta = { imageKey: string; hash: string; prompt: string };

/** The full prompt sent to the provider: the scene's picture description plus the shared style. */
export function imagePrompt(scene: Scene): string {
  const subject = scene.imagePrompt ?? `A picture that illustrates: ${scene.narration}`;
  return `${subject.trim()}\n\n${STYLE}`;
}

export function imageHash(scene: Scene, gen: ImageGen): string {
  return contentHash({
    prompt: imagePrompt(scene),
    model: gen.modelId,
    aspect: '9:16',
    v: IMAGE_PROMPT_VERSION,
  });
}

/**
 * Makes one scene's background, or reuses the stored one when the prompt and model match.
 * `fresh` (from --force) sends a new idempotency key so the provider makes a new picture.
 */
export async function imageScene(
  ctx: Context,
  gen: ImageGen,
  scene: Scene,
  fresh = false,
): Promise<{ meta: ImageMeta; skipped: boolean }> {
  const hash = imageHash(scene, gen);
  const metaKey = `images/${scene.id}-${hash}.json`;
  if (!fresh) {
    const cached = await ctx.storage.get(metaKey);
    if (cached) {
      const meta = JSON.parse(new TextDecoder().decode(cached)) as ImageMeta;
      if (await ctx.storage.exists(meta.imageKey)) return { meta, skipped: true };
    }
  }

  const prompt = imagePrompt(scene);
  // The same key on a retry stops the provider from charging twice for one picture.
  const idempotencyKey = fresh ? `${hash}-${ctx.clock.now().getTime()}` : hash;
  const result = await withRetry(
    () =>
      withTimeout(
        (signal) => gen.generate(prompt, { aspectRatio: '9:16', idempotencyKey, signal }),
        TIMEOUT_MS,
        'IMAGE_TIMEOUT',
      ),
    RETRY_DELAYS,
    (err, attempt) =>
      ctx.log.warn({ step: 'images', sceneId: scene.id, attempt, err: String(err) }, 'retrying'),
  );

  // A broken download would fail the whole render, so only real pictures are kept.
  const check = await checkImage(result.image);
  if (!check.ok) {
    throw new StepError(
      'IMAGE_INVALID',
      `the source returned a broken picture: ${check.reason}`,
      false,
    );
  }
  const format = check.format;
  const imageKey = `images/${scene.id}-${hash}.${format}`;
  await ctx.storage.put(imageKey, result.image, MIME[format]);
  const meta: ImageMeta = { imageKey, hash, prompt };
  await ctx.storage.put(
    metaKey,
    new TextEncoder().encode(JSON.stringify(meta)),
    'application/json',
  );
  return { meta, skipped: false };
}

const PICTURE_TYPES = ['png', 'jpg', 'jpeg', 'webp'] as const;

/**
 * A picture the user put in the project's `pictures/` folder as `<scene id>.png` (or .jpg/.webp).
 * It wins over any image source. It is copied under a content-hashed name, so replacing the file
 * re-renders the video. An empty, cut-off or non-picture file is reported and skipped, since it
 * would otherwise break the render.
 */
export async function providedPicture(
  ctx: Context,
  scene: Scene,
): Promise<{ key: string } | { invalid: string } | null> {
  for (const ext of PICTURE_TYPES) {
    const file = `pictures/${scene.id}.${ext}`;
    const bytes = await ctx.storage.get(file);
    if (!bytes) continue;
    const check = await checkImage(bytes);
    if (!check.ok) return { invalid: `${file} (${check.reason})` };
    const format = check.format;
    const key = `images/${scene.id}-file-${bytesHash(bytes)}.${format}`;
    if (!(await ctx.storage.exists(key))) await ctx.storage.put(key, bytes, MIME[format]);
    return { key };
  }
  return null;
}
