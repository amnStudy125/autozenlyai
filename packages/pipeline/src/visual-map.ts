import { COMPARISON_TITLE_MAX, ITEM_LIMITS, Item, type Visual, VisualType } from '@autozenly/core';
import { z } from 'zod';

export const DESCRIPTION_MAX = 300;

/**
 * A visual as the planner may return it: `type` can be free text ("split screen", "chart") or
 * missing, as long as `description` says what the viewer should see. mapVisual turns it into one
 * of the 12 components. The enum stays first in the union so the JSON schema still lists it.
 */
export const RawVisual = z.object({
  type: z.union([VisualType, z.string()]).optional(),
  description: z.string().optional(),
  text: z.array(z.string().max(60)).max(2).optional(),
  items: z.array(Item).optional(),
  left: z.array(Item).optional(),
  right: z.array(Item).optional(),
  unit: z.string().max(6).optional(),
  icons: z.array(z.string()).max(6).optional(),
});
export type RawVisual = z.infer<typeof RawVisual>;

/** Common names for each component. Keys are normalised: lowercase, words joined by "_". */
const ALIASES: Record<string, VisualType> = {
  title: 'title_card',
  hook: 'title_card',
  intro: 'title_card',
  opening: 'title_card',
  statement: 'big_statement',
  headline: 'big_statement',
  text: 'big_statement',
  big_text: 'big_statement',
  key_idea: 'big_statement',
  callout: 'big_statement',
  fact: 'big_statement',
  list: 'bullet_list',
  bullets: 'bullet_list',
  bullet_points: 'bullet_list',
  key_points: 'bullet_list',
  steps: 'numbered_steps',
  numbered_list: 'numbered_steps',
  how_to: 'numbered_steps',
  instructions: 'numbered_steps',
  checklist: 'numbered_steps',
  flow: 'process_flow',
  process: 'process_flow',
  flowchart: 'process_flow',
  diagram: 'process_flow',
  cycle: 'process_flow',
  chain: 'process_flow',
  pipeline: 'process_flow',
  cause_and_effect: 'process_flow',
  compare: 'comparison',
  versus: 'comparison',
  vs: 'comparison',
  split_screen: 'comparison',
  side_by_side: 'comparison',
  before_after: 'comparison',
  before_and_after: 'comparison',
  myth_vs_fact: 'comparison',
  pros_and_cons: 'comparison',
  grid: 'icon_grid',
  icons: 'icon_grid',
  examples: 'icon_grid',
  history: 'timeline',
  chronology: 'timeline',
  stat: 'big_number',
  statistic: 'big_number',
  number: 'big_number',
  counter: 'big_number',
  percentage: 'big_number',
  chart: 'bar_chart',
  graph: 'bar_chart',
  bar_graph: 'bar_chart',
  quotation: 'quote',
  cta: 'closing_cta',
  call_to_action: 'closing_cta',
  outro: 'closing_cta',
  end_card: 'closing_cta',
  closing: 'closing_cta',
};

/** Words in a description that point at a component, most specific first. */
const KEYWORDS: [VisualType, RegExp][] = [
  [
    'comparison',
    /\b(vs\.?|versus|compar\w*|side[- ]by[- ]side|before (and|&|vs\.?) after|myths?|pros and cons|split[- ]screen|contrast\w*|two columns)\b/,
  ],
  [
    'timeline',
    /\b(timeline|chronolog\w*|history|over the years|decades?|centur(y|ies)|year by year|milestones?)\b/,
  ],
  [
    'numbered_steps',
    /\b(steps?|step[- ]by[- ]step|how to|instructions?|numbered|checklist|recipe|in order)\b/,
  ],
  [
    'process_flow',
    /\b(flow\w*|process|cycle|chain|pipeline|arrows?|leads? to|cause and effect|diagram|stages?)\b/,
  ],
  ['bar_chart', /\b(bar|bars|chart|graph)\b/],
  ['big_number', /(%|\b(statistic|stat|percent\w*|figure|counter|big number|huge number)\b)/],
  ['icon_grid', /\b(grid|icons?|tiles?|examples|categories|kinds of|types of)\b/],
  ['bullet_list', /\b(list|bullets?|points|reasons|tips|key facts)\b/],
  ['quote', /\b(quote|quotation)\b/],
  ['closing_cta', /\b(call to action|cta|outro|subscribe|follow for more|end card)\b/],
  ['title_card', /\b(title card|title|hook|opening)\b/],
  ['big_statement', /\b(statement|headline|big text|large text|bold text|key idea)\b/],
];

const TEXT_TYPES: readonly VisualType[] = ['title_card', 'big_statement', 'closing_cta'];

function normalise(type: string): string {
  return type
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

/** Cuts at a word boundary so a long description or narration still reads well. */
function clip(text: string, max: number): string {
  const t = text.trim().replace(/\s+/g, ' ');
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const space = cut.lastIndexOf(' ');
  return (space > max * 0.5 ? cut.slice(0, space) : t.slice(0, max)).replace(/[\s,;:.-]+$/, '');
}

/** On-screen lines for a text-only layout, from what the scene already has. */
function textLines(raw: RawVisual, narration: string): string[] {
  const own = (raw.text ?? []).map((l) => l.trim()).filter(Boolean);
  if (own.length) return own;
  const firstItem = [...(raw.items ?? []), ...(raw.left ?? [])][0]?.label?.trim();
  if (firstItem) return [firstItem];
  const sentence = narration.split(/(?<=[.!?])\s/)[0] ?? narration;
  return [clip(sentence, 60)];
}

const hasValue = (i: Item) =>
  typeof i.value === 'number' && Number.isFinite(i.value) && i.value >= 0;

/** Builds `type` from the raw fields, or returns null when the scene lacks what it needs. */
function build(type: VisualType, raw: RawVisual, narration: string): Visual | null {
  const items = raw.items ?? [];
  const limits = ITEM_LIMITS[type];
  const withinLimits = (list: Item[]) => {
    if (!limits) return list;
    return list.length < limits[0] ? null : list.slice(0, limits[1]);
  };
  const heading = raw.text?.[0]?.trim() ? [raw.text[0].trim()] : undefined;

  switch (type) {
    case 'title_card':
    case 'big_statement':
    case 'closing_cta':
      return { type, text: textLines(raw, narration) };
    case 'quote': {
      // Only with an actual quotation and who said it; never invented from a description.
      const lines = (raw.text ?? []).map((l) => l.trim()).filter(Boolean);
      return lines.length === 2 ? { type, text: lines } : null;
    }
    case 'comparison': {
      const left = (raw.left ?? []).slice(0, 3);
      const right = (raw.right ?? []).slice(0, 3);
      if (!left.length || !right.length) return null;
      const titles = (raw.text ?? []).map((l) => clip(l, COMPARISON_TITLE_MAX));
      return { type, left, right, ...(titles.length ? { text: titles } : {}) };
    }
    case 'bar_chart': {
      const list = withinLimits(items);
      if (!list?.every(hasValue)) return null;
      return { type, items: list, unit: raw.unit, text: heading };
    }
    case 'big_number': {
      const first = items.find(hasValue);
      if (!first) return null;
      return { type, items: [first], unit: raw.unit, text: heading };
    }
    case 'icon_grid':
    case 'process_flow': {
      const list = withinLimits(items);
      if (!list) return null;
      return { type, items: list, text: heading, icons: raw.icons };
    }
    case 'bullet_list':
    case 'numbered_steps':
    case 'timeline': {
      const list = withinLimits(items);
      if (!list) return null;
      return { type, items: list, text: type === 'bullet_list' ? undefined : heading };
    }
  }
}

/** Drops undefined keys so storyboard.json stays tidy. */
function tidy(v: Visual): Visual {
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)) as Visual;
}

/** The component the data itself suggests when the words don't settle it. */
function byShape(raw: RawVisual): VisualType[] {
  const items = raw.items ?? [];
  const out: VisualType[] = [];
  if (raw.left?.length && raw.right?.length) out.push('comparison');
  if (items.length >= 2 && items.every(hasValue)) {
    const years = items.every((i) => {
      const v = i.value ?? 0;
      return Number.isInteger(v) && v >= 1000 && v <= 2100;
    });
    out.push(years ? 'timeline' : 'bar_chart');
  }
  if (items.length === 1 && items.every(hasValue)) out.push('big_number');
  if (items.length >= 2) out.push('bullet_list', 'icon_grid');
  return out;
}

export interface MappedVisual {
  visual: Visual;
  /** What the planner asked for, when it was not one of the 12 components as given. */
  from?: string;
}

/**
 * Maps a planner visual onto one of the 12 components. A visual that already names an enabled
 * component is returned as it is (strict validation and the repair loop handle its content).
 * Otherwise the free-text type, then the description's words, then the scene role, then the
 * shape of the data pick a component the scene's own data can fill; big_statement always fits.
 * The description is kept either way.
 */
export function mapVisual(
  raw: RawVisual,
  scene: { role: 'hook' | 'body' | 'closing'; narration: string },
  enabled: readonly string[],
): MappedVisual {
  const description = raw.description?.trim() ? clip(raw.description, DESCRIPTION_MAX) : undefined;
  const keep = description ? { description } : {};
  const given = raw.type?.trim() ?? '';

  if (VisualType.safeParse(given).success && enabled.includes(given)) {
    const { type: _t, description: _d, ...rest } = raw;
    return {
      visual: tidy({ ...(rest as Omit<Visual, 'type'>), type: given as VisualType, ...keep }),
    };
  }

  const candidates: VisualType[] = [];
  const alias = ALIASES[normalise(given)] ?? VisualType.safeParse(normalise(given)).data;
  if (alias) candidates.push(alias);
  if (scene.role === 'hook') candidates.push('title_card');
  if (scene.role === 'closing') candidates.push('closing_cta');
  const words = `${given} ${description ?? ''}`.toLowerCase();
  for (const [type, re] of KEYWORDS) if (re.test(words)) candidates.push(type);
  candidates.push(...byShape(raw), 'big_statement');

  const hasList = (raw.items?.length ?? 0) >= 2 || Boolean(raw.left?.length && raw.right?.length);
  for (const [i, type] of candidates.entries()) {
    if (!enabled.includes(type) && type !== 'big_statement') continue;
    // A text layout would throw away a body scene's list, so it only wins when the planner named
    // it outright or nothing else fits.
    const last = i === candidates.length - 1;
    if (scene.role === 'body' && hasList && TEXT_TYPES.includes(type) && type !== alias && !last) {
      continue;
    }
    const visual = build(type, raw, scene.narration);
    if (visual) return { visual: tidy({ ...visual, ...keep }), from: given || '(no type)' };
  }
  // Unreachable: big_statement always builds. Kept for the type checker.
  return {
    visual: { type: 'big_statement', text: textLines(raw, scene.narration), ...keep },
    from: given || '(no type)',
  };
}
