import { describe, expect, it } from 'vitest';
import { canonicalJson, contentHash } from '../src/hash';

describe('contentHash', () => {
  it('is 16 hex characters', () => {
    expect(contentHash({ a: 1 })).toMatch(/^[0-9a-f]{16}$/);
  });

  it('ignores key order', () => {
    expect(contentHash({ a: 1, b: { c: 2, d: 3 } })).toBe(contentHash({ b: { d: 3, c: 2 }, a: 1 }));
  });

  it('changes when a value changes', () => {
    expect(contentHash({ narration: 'hi', speed: 1 })).not.toBe(
      contentHash({ narration: 'hi', speed: 1.1 }),
    );
  });

  it('hashes dates by value and rejects other class instances', () => {
    expect(contentHash({ at: new Date(0) })).not.toBe(contentHash({ at: new Date(1) }));
    expect(() => contentHash({ m: new Map() })).toThrow();
  });

  it('keeps array order and drops undefined keys', () => {
    expect(canonicalJson({ b: [2, 1], a: undefined })).toBe('{"b":[2,1]}');
  });
});
