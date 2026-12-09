import type { SceneData } from '../scenes/types';
import type { ArtName } from './art';

/**
 * Which illustration a scene gets, from the icons the planner chose and the scene's words
 * (English and Roman Hinglish). Icon hints win over words; the generic sparkle is the fallback.
 */
const ICON_HINTS: Record<string, ArtName> = {
  lightbulb: 'lightbulb',
  'lightbulb-off': 'lightbulb',
  brain: 'lightbulb',
  book: 'book',
  'book-open': 'book',
  'graduation-cap': 'book',
  sun: 'sun',
  'sun-medium': 'sun',
  leaf: 'plant',
  sprout: 'plant',
  'tree-pine': 'plant',
  coins: 'coins',
  wallet: 'coins',
  banknote: 'coins',
  'dollar-sign': 'coins',
  'trending-up': 'chart',
  'chart-line': 'chart',
  'bar-chart': 'chart',
  'chart-column': 'chart',
  'piggy-bank': 'piggy',
  calendar: 'calendar',
  clock: 'calendar',
  percent: 'percent',
  'indian-rupee': 'rupee',
  globe: 'globe',
  earth: 'globe',
  droplet: 'drop',
  droplets: 'drop',
  sparkles: 'sparkle',
  star: 'sparkle',
};

/** Words, in priority order of the illustration they point to. */
const WORDS: [ArtName, string[]][] = [
  ['piggy', ['save', 'saving', 'savings', 'bachat', 'bachao', 'piggy']],
  ['percent', ['percent', 'interest', 'rate', 'byaj', 'pratishat']],
  ['rupee', ['rupee', 'rupees', 'rupaye', 'rupaya', 'rs', 'inr']],
  [
    'chart',
    [
      'growth',
      'grow',
      'grows',
      'return',
      'returns',
      'invest',
      'investment',
      'market',
      'stock',
      'stocks',
      'badhta',
      'badhti',
      'profit',
    ],
  ],
  [
    'coins',
    [
      'money',
      'paisa',
      'paise',
      'cash',
      'coin',
      'coins',
      'income',
      'earn',
      'kamata',
      'kamati',
      'price',
      'cost',
    ],
  ],
  [
    'calendar',
    [
      'year',
      'years',
      'month',
      'months',
      'saal',
      'mahina',
      'mahine',
      'time',
      'daily',
      'day',
      'days',
      'week',
    ],
  ],
  ['sun', ['sun', 'sunlight', 'light', 'suraj', 'dhoop', 'sky', 'aasman', 'aasmaan', 'day']],
  ['drop', ['water', 'rain', 'pani', 'paani', 'ocean', 'drink']],
  [
    'plant',
    [
      'plant',
      'plants',
      'leaf',
      'leaves',
      'tree',
      'trees',
      'seed',
      'paudha',
      'patti',
      'photosynthesis',
      'chlorophyll',
      'green',
    ],
  ],
  [
    'globe',
    ['earth', 'world', 'planet', 'country', 'duniya', 'global', 'air', 'oxygen', 'atmosphere'],
  ],
  [
    'book',
    [
      'learn',
      'lesson',
      'study',
      'school',
      'book',
      'read',
      'padh',
      'padhai',
      'teacher',
      'student',
      'exam',
      'class',
    ],
  ],
  [
    'lightbulb',
    [
      'idea',
      'why',
      'how',
      'think',
      'tip',
      'secret',
      'kyun',
      'kaise',
      'socho',
      'samjho',
      'matlab',
      'means',
      'smart',
    ],
  ],
];

/** Lowercase words, punctuation dropped (the browser bundle can't import @autozenly/core). */
function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s']/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

type ArtScene = Pick<SceneData, 'visual'> & { narration?: string };

export function pickArt(scene: ArtScene): ArtName {
  return artCandidates(scene)[0] ?? 'sparkle';
}

/**
 * One illustration per scene, in order, never the same as the one just shown when the scene has
 * another match (its next icon or keyword, else the sparkle). Only scenes that show an
 * illustration (`shows`) count, so two illustrated scenes in a row always differ when they can.
 */
export function pickArts(scenes: ArtScene[], shows: (s: ArtScene) => boolean): (ArtName | null)[] {
  let prev: ArtName | null = null;
  return scenes.map((s) => {
    if (!shows(s)) return null;
    const list = artCandidates(s);
    const art = list.find((a) => a !== prev) ?? list[0] ?? 'sparkle';
    prev = art;
    return art;
  });
}

/** Every illustration that fits the scene, best first, ending with the generic sparkle. */
export function artCandidates(scene: ArtScene): ArtName[] {
  const out: ArtName[] = [];
  const add = (a: ArtName | undefined) => {
    if (a && !out.includes(a)) out.push(a);
  };
  const v = scene.visual;
  const hints = [
    ...(v.icons ?? []),
    ...(v.items ?? []).map((i) => i.icon),
    ...(v.left ?? []).map((i) => i.icon),
    ...(v.right ?? []).map((i) => i.icon),
  ];
  for (const h of hints) add(h ? ICON_HINTS[h.toLowerCase()] : undefined);
  const words = new Set(
    tokens(
      [
        ...(v.text ?? []),
        ...[...(v.items ?? []), ...(v.left ?? []), ...(v.right ?? [])].map((i) => i.label),
        scene.narration ?? '',
        v.description ?? '',
      ].join(' '),
    ),
  );
  for (const [art, list] of WORDS) {
    if (list.some((w) => words.has(w))) add(art);
  }
  add('sparkle');
  return out;
}
