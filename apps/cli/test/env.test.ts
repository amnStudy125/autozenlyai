import { describe, expect, it } from 'vitest';
import { parseOfflineCredits } from '../src/env';

describe('parseOfflineCredits', () => {
  it('reads "used/limit" and ignores anything else', () => {
    expect(parseOfflineCredits('9900/10000')).toEqual({ used: 9_900, limit: 10_000 });
    expect(parseOfflineCredits(' 5 / 10 ')).toEqual({ used: 5, limit: 10 });
    expect(parseOfflineCredits(undefined)).toBeUndefined();
    expect(parseOfflineCredits('lots')).toBeUndefined();
    expect(parseOfflineCredits('5/0')).toBeUndefined();
  });
});
