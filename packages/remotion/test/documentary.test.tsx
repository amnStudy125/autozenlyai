import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { drawOn, typed } from '../src/documentary/Doc';
import { placeIn } from '../src/documentary/places';
import { getTemplate, TEMPLATE_IDS } from '../src/templates';

describe('Documentary style', () => {
  it('is a built template with paper colours and the documentary layout', () => {
    expect(TEMPLATE_IDS).toContain('documentary');
    const t = getTemplate('documentary');
    expect(t.documentary).toBe(true);
    expect(t.cartoon).toBeUndefined();
    expect(t.bg).toBe('#F2EBDD');
    // Captions sit on a dark pill so they read on light paper.
    expect(t.caption.style).toBe('pop');
  });

  it('finds place names for the map zoom, whole words only', () => {
    expect(placeIn('How the Silk Road linked China and Rome')).toBe('Silk Road');
    expect(placeIn('Life in ancient egypt')).toBe('Egypt');
    expect(placeIn('Wall Street crashed in 2008')).toBe('Wall Street');
    expect(placeIn('Mumbai ki local trains')).toBe('Mumbai');
    expect(placeIn('Indiana Jones')).toBeNull(); // "India" inside another word
    expect(placeIn('Saving money every month')).toBeNull();
  });

  it('types titles out letter by letter and draws marks on over time', () => {
    expect(typed('Silk Road', 0)).toBe('');
    expect(typed('Silk Road', 12)).toBe('Silk');
    expect(typed('Silk Road', 200)).toBe('Silk Road');
    expect(drawOn(0, 10, 10)).toBe(0);
    expect(drawOn(15, 10, 10)).toBeGreaterThan(0.5);
    expect(drawOn(40, 10, 10)).toBe(1);
  });

  it('draws its marks without NaN', async () => {
    const { DrawnUnderline } = await import('../src/documentary/Doc');
    const svg = renderToStaticMarkup(<DrawnUnderline width={500} progress={0.5} />);
    expect(svg).toContain('<path');
    expect(svg).not.toContain('NaN');
  });
});
