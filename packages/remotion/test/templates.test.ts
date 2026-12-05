import { Settings } from '@autozenly/core';
import { describe, expect, it } from 'vitest';
import { getTemplate, TEMPLATES } from '../src/templates';

/** WCAG relative luminance of a #rrggbb color. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('templates', () => {
  it('has a template for every id the storyboard allows', () => {
    const ids = Settings.shape.templateId.options;
    expect(ids.filter((id) => !TEMPLATES[id])).toEqual([]);
    for (const id of ids) expect(getTemplate(id).id).toBe(id);
  });

  it('falls back to Clean Light for an unknown id', () => {
    expect(getTemplate('nope').id).toBe('clean-light');
  });

  it.each(Object.values(TEMPLATES))('$id keeps text readable (WCAG AA, 4.5:1)', (t) => {
    expect(contrast(t.fg, t.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.onMuted, t.muted)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.muted, t.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.accent, t.bg)).toBeGreaterThanOrEqual(3); // large display text
  });
});
