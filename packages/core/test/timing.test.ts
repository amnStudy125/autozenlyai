import { describe, expect, it } from 'vitest';
import { msToFrame, sceneDurationFrames } from '../src/timing';

describe('timing helpers', () => {
  it('adds a 300 ms tail and rounds up to whole frames', () => {
    expect(sceneDurationFrames(4700)).toBe(150); // 5.0 s × 30
    expect(sceneDurationFrames(4701)).toBe(151);
    expect(sceneDurationFrames(8000)).toBe(249); // float math used to give 250
  });

  it('converts ms to the nearest frame', () => {
    expect(msToFrame(1000)).toBe(30);
    expect(msToFrame(12_400)).toBe(372);
  });
});
