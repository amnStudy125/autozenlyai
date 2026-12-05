import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../lib/editor-content';
import { sanitizeSettings } from '../lib/preferences';

describe('sanitizeSettings', () => {
  it('accepts valid values and falls back on invalid ones', () => {
    expect(
      sanitizeSettings({
        lengthSec: 90,
        templateId: 'bold-dark',
        voiceId: 'sarah',
        musicMood: 'tech',
        tone: 'fun',
      }),
    ).toEqual({
      lengthSec: 90,
      templateId: 'bold-dark',
      voiceId: 'sarah',
      musicMood: 'tech',
      tone: 'fun',
    });

    expect(
      sanitizeSettings({
        lengthSec: 999,
        templateId: 'invalid',
        voiceId: 'unknown',
        musicMood: 'jazz',
        tone: 'angry',
      }),
    ).toEqual(DEFAULT_SETTINGS);
  });

  it('returns defaults for non-object input', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('bad')).toEqual(DEFAULT_SETTINGS);
  });
});
