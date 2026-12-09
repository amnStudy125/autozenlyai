import type { Settings } from '@autozenly/core';

/** Settings choices shown in the editor. Ids match the core schema values. */
export const TEMPLATES = [
  {
    id: 'clean-light',
    name: 'Clean Light',
    desc: 'Calm, minimal, edtech',
    img: '/home/compound-interest.webp',
  },
  {
    id: 'bold-dark',
    name: 'Bold Dark',
    desc: 'Punchy facts and finance',
    img: '/home/brain-sleep.webp',
  },
  {
    id: 'chalkboard',
    name: 'Chalkboard',
    desc: 'Friendly teacher style',
    img: '/home/photosynthesis.webp',
  },
  {
    id: 'flat-cartoon',
    name: 'Flat Cartoon',
    desc: 'Bright drawings for lessons and money basics',
    img: '/home/flat-cartoon.webp',
  },
  {
    id: 'documentary',
    name: 'Documentary',
    desc: 'Real photos on paper for history, places and money stories',
    img: '/home/documentary.webp',
  },
] as const;

/** "Let AI choose": the script writer picks one of the TEMPLATES from the topic. */
export const STYLE_AUTO = 'auto';
export const STYLE_AUTO_NAME = 'Let AI choose';

export type TemplateChoice = (typeof TEMPLATES)[number]['id'] | typeof STYLE_AUTO;

/** Display name for a style choice. */
export function styleName(id: string): string {
  if (id === STYLE_AUTO) return STYLE_AUTO_NAME;
  return TEMPLATES.find((t) => t.id === id)?.name ?? TEMPLATES[0].name;
}

/** Home dashboard template ids mapped to the editor template ids above. */
export const DASHBOARD_TO_EDITOR_TEMPLATE = {
  clean: 'clean-light',
  bold: 'bold-dark',
  chalk: 'chalkboard',
} as const satisfies Record<string, (typeof TEMPLATES)[number]['id']>;

export const VOICES = [
  { id: 'brian', name: 'Brian' },
  { id: 'rachel', name: 'Rachel' },
  { id: 'adam', name: 'Adam' },
  { id: 'sarah', name: 'Sarah' },
] as const;

export const MUSIC_MOODS = [
  { id: 'calm', name: 'Calm' },
  { id: 'upbeat', name: 'Upbeat' },
  { id: 'inspiring', name: 'Inspiring' },
  { id: 'tech', name: 'Tech' },
  { id: 'none', name: 'None' },
] as const;

export const TONES = [
  { id: 'simple', name: 'Simple' },
  { id: 'professional', name: 'Professional' },
  { id: 'fun', name: 'Fun' },
] as const;

export const LANGUAGES = [
  { id: 'en', name: 'English' },
  { id: 'hinglish', name: 'Hinglish' },
  { id: 'hi', name: 'Hindi' },
] as const;

/** Zeni the mascot: "auto" shows it with Flat Cartoon only. */
export const MASCOT_CHOICES = [
  { id: 'auto', name: 'Auto (Flat Cartoon)' },
  { id: 'on', name: 'On' },
  { id: 'off', name: 'Off' },
] as const;

export const LENGTHS = [30, 60, 90] as const;

export type LengthSec = (typeof LENGTHS)[number];

/** The subset of `Settings` the editor captures; the rest gets sensible defaults. */
export interface EditorSettings {
  lengthSec: LengthSec;
  tone: (typeof TONES)[number]['id'];
  /** A style, or "auto" to let the script writer pick one. */
  templateId: TemplateChoice;
  voiceId: (typeof VOICES)[number]['id'];
  musicMood: (typeof MUSIC_MOODS)[number]['id'];
  /** Unset means English. */
  language?: (typeof LANGUAGES)[number]['id'];
  /** Unset means "auto": on for Flat Cartoon, off for the other styles. */
  mascot?: (typeof MASCOT_CHOICES)[number]['id'];
}

export const DEFAULT_SETTINGS: EditorSettings = {
  lengthSec: 60,
  tone: 'simple',
  templateId: STYLE_AUTO,
  voiceId: 'brian',
  musicMood: 'calm',
};

export const TRY = [
  'How vaccines train your immune system',
  'Why the sky is blue',
  'What is an index fund?',
  'How large language models work',
];

/**
 * Settings for a video run: the editor's choices, with the style taken from the storyboard
 * (the planner's pick under "Let AI choose", or whatever the user changed it to since).
 */
export function runSettings(
  s: EditorSettings,
  storyboard: Pick<Settings, 'templateId' | 'styleAuto'>,
): Settings {
  const { styleAuto: _auto, ...rest } = toSettings(s);
  return {
    ...rest,
    templateId: storyboard.templateId,
    ...(storyboard.styleAuto ? { styleAuto: true } : {}),
  };
}

/** Fills the editor's settings into the full core `Settings` the pipeline expects. */
export function toSettings(s: EditorSettings): Settings {
  return {
    lengthSec: s.lengthSec,
    tone: s.tone,
    level: 'beginner',
    // "Let AI choose" sends a placeholder style; the planner replaces it with its pick.
    templateId: s.templateId === STYLE_AUTO ? 'clean-light' : s.templateId,
    ...(s.templateId === STYLE_AUTO ? { styleAuto: true } : {}),
    voiceId: s.voiceId,
    voiceModel: 'eleven_flash_v2_5',
    voiceSpeed: 1.0,
    musicMood: s.musicMood,
    captions: true,
    ...(s.language && s.language !== 'en' ? { language: s.language } : {}),
    ...(s.mascot === 'on' ? { mascot: true } : s.mascot === 'off' ? { mascot: false } : {}),
  };
}
