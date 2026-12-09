import { Storyboard } from '@autozenly/core';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  runSettings,
  STYLE_AUTO,
  styleName,
  TEMPLATES,
  toSettings,
} from '../lib/editor-content';
import { alignStyle } from '../lib/jobs';
import { sanitizeSettings } from '../lib/preferences';

const scene = (id: string, role: string) => ({
  id,
  role,
  narration: 'A short line of narration for this scene.',
  visual: { type: 'big_statement', text: ['Hello'] },
  emphasis: [],
  estDurationSec: 4,
});
const sb = (settings: Record<string, unknown>) =>
  Storyboard.parse({
    title: 'Test',
    settings,
    scenes: [
      scene('s1', 'hook'),
      scene('s2', 'body'),
      scene('s3', 'body'),
      scene('s4', 'body'),
      scene('s5', 'closing'),
    ],
  });

describe('style picker', () => {
  it('offers "Let AI choose" by default plus all five styles', () => {
    expect(DEFAULT_SETTINGS.templateId).toBe(STYLE_AUTO);
    expect(TEMPLATES.map((t) => t.id)).toEqual([
      'clean-light',
      'bold-dark',
      'chalkboard',
      'flat-cartoon',
      'documentary',
    ]);
    expect(styleName(STYLE_AUTO)).toBe('Let AI choose');
    expect(styleName('flat-cartoon')).toBe('Flat Cartoon');
  });

  it('sends "Let AI choose" to the planner as styleAuto with a placeholder style', () => {
    const s = toSettings({ ...DEFAULT_SETTINGS, templateId: STYLE_AUTO });
    expect(s.styleAuto).toBe(true);
    expect(s.templateId).toBe('clean-light');
    const picked = toSettings({ ...DEFAULT_SETTINGS, templateId: 'chalkboard' });
    expect(picked.styleAuto).toBeUndefined();
    expect(picked.templateId).toBe('chalkboard');
  });

  it("runs with the storyboard's style: the AI pick, or the user's change", () => {
    const auto = { ...DEFAULT_SETTINGS, templateId: STYLE_AUTO } as const;
    expect(runSettings(auto, { templateId: 'flat-cartoon', styleAuto: true })).toMatchObject({
      templateId: 'flat-cartoon',
      styleAuto: true,
    });
    const changed = runSettings(auto, { templateId: 'bold-dark' });
    expect(changed.templateId).toBe('bold-dark');
    expect(changed.styleAuto).toBeUndefined();
  });

  it('remembers "Let AI choose" as a saved default', () => {
    expect(sanitizeSettings({ ...DEFAULT_SETTINGS, templateId: 'auto' }).templateId).toBe('auto');
    expect(sanitizeSettings({ ...DEFAULT_SETTINGS, templateId: 'neon' }).templateId).toBe('auto');
  });

  it('server side: the request style wins, so a Flat Cartoon request never makes pictures', () => {
    const base = toSettings({ ...DEFAULT_SETTINGS, templateId: 'clean-light' });
    const story = sb({ ...base, templateId: 'clean-light' });
    const aligned = alignStyle(story, { ...base, templateId: 'flat-cartoon' });
    expect(aligned.settings.templateId).toBe('flat-cartoon');
    // Under "Let AI choose" the storyboard keeps the planner's pick.
    const picked = sb({ ...base, templateId: 'chalkboard', styleAuto: true });
    expect(alignStyle(picked, { ...base, styleAuto: true }).settings.templateId).toBe('chalkboard');
  });

  it('maps the Mascot menu to the setting, and the server follows the request', () => {
    expect(toSettings({ ...DEFAULT_SETTINGS }).mascot).toBeUndefined(); // auto
    expect(toSettings({ ...DEFAULT_SETTINGS, mascot: 'on' }).mascot).toBe(true);
    expect(toSettings({ ...DEFAULT_SETTINGS, mascot: 'off' }).mascot).toBe(false);
    expect(sanitizeSettings({ ...DEFAULT_SETTINGS, mascot: 'off' }).mascot).toBe('off');
    expect(sanitizeSettings({ ...DEFAULT_SETTINGS, mascot: 'loud' }).mascot).toBeUndefined();
    const base = toSettings({ ...DEFAULT_SETTINGS, templateId: 'flat-cartoon' });
    const story = sb({ ...base, mascot: true });
    expect(alignStyle(story, { ...base, mascot: false }).settings.mascot).toBe(false);
    expect(alignStyle(story, base).settings.mascot).toBeUndefined();
  });
});
