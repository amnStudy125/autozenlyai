import { describe, expect, it } from 'vitest';
import { FALLBACK_ICON, iconBody, normalizeIconName } from '../src/icons';

describe('icons', () => {
  it('normalizes the names a planner tends to write', () => {
    expect(normalizeIconName('Lucide:Light Bulb')).toBe('light-bulb');
    expect(normalizeIconName(' shield_check ')).toBe('shield-check');
    expect(normalizeIconName('mdi:sun')).toBe('sun');
  });

  it('finds icons, follows aliases, and returns null for unknown names', () => {
    expect(iconBody('sun')).toContain('<circle');
    expect(iconBody('Lucide:Sun')).toBe(iconBody('sun'));
    expect(iconBody('definitely-not-an-icon')).toBeNull();
    expect(iconBody(FALLBACK_ICON)).not.toBeNull();
  });

  it('has every icon the planner prompt suggests and the layouts use', () => {
    const names = [
      ...'sun cloud eye zap droplet leaf heart brain globe rocket clock dollar-sign shield-check lightbulb users'.split(
        ' ',
      ),
      'arrow-down',
    ];
    expect(names.filter((n) => !iconBody(n))).toEqual([]);
  });
});
