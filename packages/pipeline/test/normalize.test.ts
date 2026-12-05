import { describe, expect, it } from 'vitest';
import { normalizeForSpeech } from '../src/normalize';

describe('normalizeForSpeech', () => {
  it('reads currency, scales, percent and acronyms', () => {
    expect(normalizeForSpeech('AI raised $1.5M, up 40% & growing')).toBe(
      'A.I. raised 1.5 million dollars, up 40 percent and growing',
    );
    expect(normalizeForSpeech('$300 for 20K users')).toBe('300 dollars for 20 thousand users');
  });

  it('keeps years and unknown words', () => {
    expect(normalizeForSpeech('In 1969 NASA landed')).toBe('In 1969 NASA landed');
  });
});
