import { z } from 'zod';

/** The 12 motion-graphics scene components the renderer knows how to draw. */
export const VisualType = z.enum([
  'title_card',
  'big_statement',
  'bullet_list',
  'numbered_steps',
  'process_flow',
  'comparison',
  'icon_grid',
  'timeline',
  'big_number',
  'bar_chart',
  'quote',
  'closing_cta',
]);
export type VisualType = z.infer<typeof VisualType>;

export const Item = z.object({
  label: z.string().max(40),
  icon: z.string().optional(),
  value: z.number().optional(),
  /** A word from the scene's narration; the item appears when it is spoken. */
  cue: z.string().trim().min(1).optional(),
});
export type Item = z.infer<typeof Item>;

export const Visual = z.object({
  type: VisualType,
  /** Free-text description from the LLM, kept after it is mapped to parameters. */
  description: z.string().max(300).optional(),
  /** On-screen lines. */
  text: z.array(z.string().max(60)).max(2).optional(),
  items: z.array(Item).max(6).optional(),
  left: z.array(Item).max(3).optional(),
  right: z.array(Item).max(3).optional(),
  unit: z.string().max(6).optional(),
  icons: z.array(z.string()).max(6).optional(),
});
export type Visual = z.infer<typeof Visual>;

/**
 * The items a scene reveals one by one, in order. A comparison reveals its left column, then its
 * right; cue frames are indexed into this list.
 */
export function revealItems(visual: Visual): Item[] {
  return visual.type === 'comparison'
    ? [...(visual.left ?? []), ...(visual.right ?? [])]
    : (visual.items ?? []);
}

/** How many items each list-style layout can show without crowding the frame. */
export const ITEM_LIMITS: Partial<Record<VisualType, [min: number, max: number]>> = {
  bullet_list: [2, 5],
  numbered_steps: [2, 5],
  process_flow: [2, 4],
  timeline: [2, 5],
  icon_grid: [2, 6],
  bar_chart: [2, 5],
  big_number: [1, 1],
};

/** Column titles sit side by side, so they must stay short to fit on two lines. */
export const COMPARISON_TITLE_MAX = 24;

export const SceneRole = z.enum(['hook', 'body', 'closing']);

/** Scene fields without the cross-field rules; the planner parses loosely with these first. */
export const SceneFields = z.object({
  /** Stable across edits: 's1', 's2', ... */
  id: z.string().min(1),
  role: SceneRole,
  narration: z.string().min(3).max(400),
  visual: Visual,
  emphasis: z.array(z.string()).max(4).default([]),
  /** What the background picture shows; scenes without one fall back to their narration. */
  imagePrompt: z.string().trim().min(3).max(400).optional(),
  /**
   * What the voice reads, when it differs from the narration (the captions). Hinglish narration is
   * in Roman letters for the captions, and its voiceText is the same words in Devanagari, which
   * the free Hindi voice pronounces correctly.
   */
  voiceText: z.string().trim().min(3).max(800).optional(),
  estDurationSec: z.number().positive(),
});

/** Lowercase word tokens with punctuation stripped, used to check cue words. */
export function narrationTokens(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/[\u2018\u2019\u02BC]/g, "'") // curly apostrophes → straight
      // Marks (\p{M}) stay: Devanagari vowel signs are marks, and words must not split at them.
      .replace(/[^\p{L}\p{M}\p{N}\s']/gu, ' ') // hyphens split words: "AI-powered" → ai, powered
      .split(/\s+/)
      .filter(Boolean)
  );
}

export const Scene = SceneFields.superRefine((scene, ctx) => {
  const { visual } = scene;
  const items = visual.items ?? [];

  const limits = ITEM_LIMITS[visual.type];
  if (limits && (items.length < limits[0] || items.length > limits[1])) {
    const [min, max] = limits;
    ctx.addIssue({
      code: 'custom',
      path: ['visual', 'items'],
      message:
        min === max
          ? `${visual.type} needs exactly ${min} item`
          : `${visual.type} needs ${min}–${max} items`,
    });
  }
  if (visual.type === 'bar_chart' || visual.type === 'big_number') {
    items.forEach((item, i) => {
      if (item.value === undefined || !Number.isFinite(item.value) || item.value < 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['visual', 'items', i, 'value'],
          message: `${visual.type} items need a number value of 0 or more`,
        });
      }
    });
  }
  const TEXT_TYPES = ['title_card', 'big_statement', 'closing_cta', 'quote'];
  if (TEXT_TYPES.includes(visual.type) && !visual.text?.some((l) => l.trim())) {
    ctx.addIssue({
      code: 'custom',
      path: ['visual', 'text'],
      message: `${visual.type} needs at least one line of text`,
    });
  }
  if (visual.type === 'comparison') {
    (visual.text ?? []).forEach((line, i) => {
      if (line.trim().length > COMPARISON_TITLE_MAX) {
        ctx.addIssue({
          code: 'custom',
          path: ['visual', 'text', i],
          message: `comparison column titles are at most ${COMPARISON_TITLE_MAX} characters`,
        });
      }
    });
  }
  if (visual.type === 'comparison' && (!visual.left?.length || !visual.right?.length)) {
    ctx.addIssue({
      code: 'custom',
      path: ['visual'],
      message: 'comparison needs both left and right items',
    });
  }

  const words = new Set(narrationTokens(scene.narration));
  const allItems: [string, Item[]][] = [
    ['items', items],
    ['left', visual.left ?? []],
    ['right', visual.right ?? []],
  ];
  for (const [key, list] of allItems) {
    list.forEach((item, i) => {
      if (!item.cue) return;
      const cueWords = narrationTokens(item.cue);
      if (cueWords.length === 0 || !cueWords.every((w) => words.has(w))) {
        ctx.addIssue({
          code: 'custom',
          path: ['visual', key, i, 'cue'],
          message: `cue "${item.cue}" does not appear in the scene narration`,
        });
      }
    });
  }
});
export type Scene = z.infer<typeof Scene>;

/** The video's language: English, Hindi (Devanagari) or Hinglish (Roman Hindi mixed with English). */
export const Language = z.enum(['en', 'hi', 'hinglish']);
export type Language = z.infer<typeof Language>;

/** The video styles (templates) the renderer draws. */
export const TemplateId = z.enum([
  'clean-light',
  'bold-dark',
  'chalkboard',
  'flat-cartoon',
  'documentary',
]);
export type TemplateId = z.infer<typeof TemplateId>;

/** Styles that draw their own backgrounds, so no background pictures are made or paid for. */
export const DRAWN_BACKGROUND_TEMPLATES: readonly TemplateId[] = ['flat-cartoon'];

export function usesPictures(templateId: TemplateId): boolean {
  return !DRAWN_BACKGROUND_TEMPLATES.includes(templateId);
}

/**
 * Styles that show real stock photos (Documentary). They take pictures from the stock-photo
 * source only; AI pictures stay off for them, and with no stock source they draw placeholders.
 */
export const STOCK_PHOTO_TEMPLATES: readonly TemplateId[] = ['documentary'];

/** Where a style's scene pictures come from. */
export function pictureSource(templateId: TemplateId): 'none' | 'stock' | 'ai' {
  if (!usesPictures(templateId)) return 'none';
  return STOCK_PHOTO_TEMPLATES.includes(templateId) ? 'stock' : 'ai';
}

/** Styles that show Zeni the mascot unless it is turned off. */
export const MASCOT_DEFAULT_TEMPLATES: readonly TemplateId[] = ['flat-cartoon'];

/** Whether the mascot appears: the explicit setting, else on for Flat Cartoon only. */
export function mascotOn(s: { templateId: TemplateId; mascot?: boolean }): boolean {
  return s.mascot ?? MASCOT_DEFAULT_TEMPLATES.includes(s.templateId);
}

export const Settings = z.object({
  lengthSec: z.union([z.literal(30), z.literal(60), z.literal(90)]),
  tone: z.enum(['simple', 'professional', 'fun']),
  level: z.enum(['beginner', 'intermediate']),
  templateId: TemplateId,
  /**
   * "Let AI choose": the planner picks templateId from the topic (any templateId given is
   * only a placeholder). It stays true on the storyboard to show the style was picked for you.
   */
  styleAuto: z.boolean().optional(),
  /** Zeni the mascot on or off; unset means on for Flat Cartoon only. */
  mascot: z.boolean().optional(),
  voiceId: z.string().min(1),
  voiceModel: z.string().min(1),
  voiceSpeed: z.number().min(0.8).max(1.2),
  musicMood: z.enum(['calm', 'upbeat', 'inspiring', 'tech', 'none']),
  captions: z.boolean(),
  /** Unset means English, so older storyboards stay valid. */
  language: Language.optional(),
});
export type Settings = z.infer<typeof Settings>;

export const CaptionOverride = z.object({
  sceneId: z.string(),
  wordIndex: z.number().int().nonnegative(),
  text: z.string(),
});
export type CaptionOverride = z.infer<typeof CaptionOverride>;

/** The single source of truth for a video: every later pipeline step derives from it. */
export const Storyboard = z
  .object({
    title: z.string().max(100),
    settings: Settings,
    scenes: z.array(Scene).min(5).max(12),
    captionOverrides: z.array(CaptionOverride).default([]),
  })
  .superRefine((sb, ctx) => {
    const first = sb.scenes[0];
    const last = sb.scenes.at(-1);
    if (first && first.role !== 'hook') {
      ctx.addIssue({
        code: 'custom',
        path: ['scenes', 0, 'role'],
        message: 'the first scene must be the hook',
      });
    }
    if (last && last.role !== 'closing') {
      ctx.addIssue({
        code: 'custom',
        path: ['scenes', sb.scenes.length - 1, 'role'],
        message: 'the last scene must be the closing',
      });
    }
    if (sb.settings.language === 'hinglish') {
      sb.scenes.forEach((s, i) => {
        if (!s.voiceText) {
          ctx.addIssue({
            code: 'custom',
            path: ['scenes', i, 'voiceText'],
            message: 'Hinglish scenes need a voiceText: the narration written in Devanagari',
          });
        }
      });
    }
    const ids = new Set(sb.scenes.map((s) => s.id));
    sb.captionOverrides.forEach((o, i) => {
      if (!ids.has(o.sceneId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['captionOverrides', i, 'sceneId'],
          message: `no scene with id "${o.sceneId}"`,
        });
      }
    });
    const seen = new Set<string>();
    sb.scenes.forEach((s, i) => {
      if (seen.has(s.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['scenes', i, 'id'],
          message: `duplicate scene id "${s.id}"`,
        });
      }
      seen.add(s.id);
    });
  });
export type Storyboard = z.infer<typeof Storyboard>;

/** Sum of estimated scene durations, in seconds. */
export function estimatedDurationSec(sb: Pick<Storyboard, 'scenes'>): number {
  return sb.scenes.reduce((sum, s) => sum + s.estDurationSec, 0);
}

/** True when the estimated length is within ±15% of the target length. */
export function fitsTargetLength(sb: Storyboard, tolerance = 0.15): boolean {
  const target = sb.settings.lengthSec;
  return Math.abs(estimatedDurationSec(sb) - target) <= target * tolerance;
}
