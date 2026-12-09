import { CaptionOverride, Settings, StepName, Storyboard } from '@autozenly/core';
import { type ZodType, z } from 'zod';

export const DEFAULT_SETTINGS: Settings = {
  lengthSec: 60,
  tone: 'simple',
  level: 'beginner',
  templateId: 'clean-light',
  voiceId: 'brian',
  voiceModel: 'eleven_flash_v2_5',
  voiceSpeed: 1,
  musicMood: 'calm',
  captions: true,
};

export const ProjectInput = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('topic'),
    topic: z.string().trim().min(3).max(200),
    settings: Settings,
    createdAt: z.string(),
  }),
  z.object({
    mode: z.literal('notes'),
    notes: z.string().trim().min(3).max(8000),
    title: z.string().max(200),
    settings: Settings,
    createdAt: z.string(),
  }),
]);
export type ProjectInput = z.infer<typeof ProjectInput>;

export const StepState = z.object({
  status: z.enum(['pending', 'running', 'done', 'failed']),
  inputHash: z.string().optional(),
  outputs: z.array(z.string()).optional(),
  /** Non-fatal problems, e.g. captions using estimated timing because transcription failed. */
  warnings: z.array(z.string()).optional(),
  startedAt: z.string().optional(),
  finishedAt: z.string().optional(),
  error: z.object({ code: z.string(), message: z.string(), retryable: z.boolean() }).optional(),
});
export type StepState = z.infer<typeof StepState>;

export const ProjectState = z.object({
  slug: z.string(),
  // Partial, so state files written before a step existed (e.g. images) still load.
  steps: z.partialRecord(StepName, StepState),
  usage: z.object({
    llmCalls: z.number(),
    ttsChars: z.number(),
    sttSec: z.number(),
    images: z.number().default(0),
  }),
  renders: z.array(
    z.object({
      version: z.number(),
      composeHash: z.string(),
      /** Renderer code version; a template or component change re-renders. */
      rendererKey: z.string().optional(),
      video: z.string(),
      thumbnail: z.string().optional(),
    }),
  ),
});
export type ProjectState = z.infer<typeof ProjectState>;

export function emptyState(slug: string): ProjectState {
  const pending = { status: 'pending' } as const;
  return {
    slug,
    steps: {
      plan: pending,
      voice: pending,
      timing: pending,
      images: pending,
      compose: pending,
      render: pending,
    },
    usage: { llmCalls: 0, ttsChars: 0, sttSec: 0, images: 0 },
    renders: [],
  };
}

export const CaptionOverridesFile = z.array(CaptionOverride);

/** File names inside a project folder. */
export const FILES = {
  input: 'input.json',
  storyboard: 'storyboard.json',
  overrides: 'captions.overrides.json',
  renderInput: 'render-input.json',
  state: 'state.json',
  /** Who took each stock photo (Documentary), written when stock photos are used. */
  photoCredits: 'photo-credits.json',
} as const;

/** "scenes.2.visual.items: bullet_list needs 2–5 items" — one line per problem. */
export function formatIssues(err: z.ZodError): string {
  return err.issues
    .map((i) => `  ${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`)
    .join('\n');
}

export class InvalidFileError extends Error {
  constructor(file: string, err: z.ZodError) {
    super(`${file} is invalid:\n${formatIssues(err)}`);
    this.name = 'InvalidFileError';
  }
}

/** Parses JSON text with a schema; errors name the file, the field path and the rule. */
export function parseFile<T>(file: string, text: string, schema: ZodType<T>): T {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`${file} is not valid JSON: ${(e as Error).message}`);
  }
  const res = schema.safeParse(data);
  if (!res.success) throw new InvalidFileError(file, res.error);
  return res.data;
}

export { Storyboard };

/**
 * Folder name for a topic. Keeps letters from any script ("क्या है AI?" → "क्या-है-ai"),
 * drops accents on Latin letters and strips emoji and punctuation.
 */
export function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/([a-z])\p{M}+/gu, '$1')
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/[\s_-]+/g, '-');
  return Array.from(slug).slice(0, 60).join('').replace(/-+$/, '') || 'project';
}
