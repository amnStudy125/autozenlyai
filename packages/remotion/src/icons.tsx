import lucide from '@iconify-json/lucide/icons.json';

type IconSet = {
  icons: Record<string, { body: string; width?: number; height?: number }>;
  aliases?: Record<string, { parent: string }>;
  width?: number;
  height?: number;
};

const SET = lucide as IconSet;
/** Shown when the storyboard names an icon Lucide doesn't have. */
export const FALLBACK_ICON = 'circle-dot';

/** "Lucide:Light Bulb" → "light-bulb". */
export function normalizeIconName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/^(lucide|mdi|tabler|i-lucide)[:/-]/, '')
    .replace(/[\s_]+/g, '-');
}

/** The icon's SVG body, following aliases; null if Lucide has no such icon. */
export function iconBody(name: string): string | null {
  let key = normalizeIconName(name);
  for (let hops = 0; hops < 4; hops++) {
    const icon = SET.icons[key];
    if (icon) return icon.body;
    const alias = SET.aliases?.[key];
    if (!alias) return null;
    key = alias.parent;
  }
  return null;
}

/** A Lucide icon (bundled with the renderer, so no network at render time). */
export function Icon({ name, size, color }: { name?: string; size: number; color: string }) {
  const body = (name && iconBody(name)) || iconBody(FALLBACK_ICON) || '';
  const w = SET.width ?? 24;
  const h = SET.height ?? 24;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${w} ${h}`}
      style={{ color, flex: '0 0 auto', display: 'block' }}
      aria-hidden="true"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: the SVG body comes from the bundled Lucide icon set, never from user input
      dangerouslySetInnerHTML={{ __html: body }}
    />
  );
}
