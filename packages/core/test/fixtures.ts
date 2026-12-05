import type { Settings } from '../src/storyboard';

export const settings: Settings = {
  lengthSec: 60,
  tone: 'simple',
  level: 'beginner',
  templateId: 'clean-light',
  voiceId: 'brian',
  voiceModel: 'eleven_multilingual_v2',
  voiceSpeed: 1,
  musicMood: 'calm',
  captions: true,
};

export function scene(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    role: 'body',
    narration: 'Sunlight holds every color of the rainbow.',
    visual: { type: 'big_statement', text: ['Sunlight holds every color'] },
    estDurationSec: 12,
    ...overrides,
  };
}

/** Five scenes with valid roles (hook first, closing last). */
export function scenes(
  ids = ['s1', 's2', 's3', 's4', 's5'],
  overrides: Record<string, unknown> = {},
) {
  return ids.map((id, i) =>
    scene(id, { role: i === 0 ? 'hook' : i === ids.length - 1 ? 'closing' : 'body', ...overrides }),
  );
}

export function storyboard(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Why is the sky blue?',
    settings,
    scenes: scenes(),
    ...overrides,
  };
}
