import { describe, expect, it } from 'vitest';
import { transition } from '../src/project';

describe('project status machine', () => {
  it('walks the happy path from draft to ready', () => {
    let s = transition('draft', { type: 'generate_requested' });
    expect(s).toBe('voicing');
    s = transition('voicing', { type: 'voicing_done' });
    expect(s).toBe('timing');
    s = transition('timing', { type: 'timing_done' });
    expect(s).toBe('imaging');
    s = transition('imaging', { type: 'images_done' });
    expect(s).toBe('composing');
    s = transition('composing', { type: 'composed' });
    expect(s).toBe('rendering');
    expect(transition('rendering', { type: 'rendered' })).toBe('ready');
  });

  it('skips voice and timing for a visual-only change', () => {
    expect(transition('outdated', { type: 'generate_requested', visualsOnly: true })).toBe(
      'imaging',
    );
  });

  it('marks a ready project outdated when edited', () => {
    expect(transition('ready', { type: 'edited' })).toBe('outdated');
  });

  it('fails a running step and retries into that step', () => {
    expect(transition('timing', { type: 'step_failed', step: 'timing' })).toBe('failed');
    expect(transition('failed', { type: 'retry', failedStep: 'timing' })).toBe('timing');
  });

  it('allows edits on drafts and outdated projects', () => {
    expect(transition('draft', { type: 'edited' })).toBe('draft');
    expect(transition('outdated', { type: 'edited' })).toBe('outdated');
  });

  it('lets a failed project be edited and regenerated', () => {
    expect(transition('failed', { type: 'edited' })).toBe('draft');
    expect(transition('failed', { type: 'generate_requested' })).toBe('voicing');
  });

  it('refuses a visual-only run on a draft that has never been voiced', () => {
    expect(transition('draft', { type: 'generate_requested', visualsOnly: true })).toBeNull();
  });

  it('only fails the step that is running', () => {
    expect(transition('voicing', { type: 'step_failed', step: 'render' })).toBeNull();
  });

  it('refuses events that do not apply', () => {
    expect(transition('rendering', { type: 'generate_requested' })).toBeNull();
    expect(transition('draft', { type: 'step_failed', step: 'plan' })).toBeNull();
  });
});
