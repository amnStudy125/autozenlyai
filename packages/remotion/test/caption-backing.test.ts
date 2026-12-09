import { describe, expect, it } from 'vitest';
import { captionBacking } from '../src/Captions';
import { getTemplate, TEMPLATE_IDS } from '../src/templates';

describe('caption backing', () => {
  it('puts every caption chunk on a backing in every style, so all words read over photos', () => {
    for (const id of TEMPLATE_IDS) {
      const t = getTemplate(id);
      const b = captionBacking(t, t.caption.style !== 'box');
      expect(b.background, id).not.toBe('transparent');
      expect(b.background, id).toBeTruthy();
    }
  });

  it('box style (Bold Dark) gets a dark band behind the whole chunk plus outlined letters', () => {
    const b = captionBacking(getTemplate('bold-dark'), false);
    expect(b.background).toMatch(/rgba\(13,14,18,0\.8/);
    expect(b.textShadow).toBeTruthy();
  });

  it('Clean Light pill has a thin dark ring so its edge shows on near-white photos', () => {
    expect(getTemplate('clean-light').caption.shadow).toMatch(/^0 0 0 2px rgba\(21,23,26/);
  });
});
