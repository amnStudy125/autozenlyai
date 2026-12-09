import { TemplateId } from '@autozenly/core';

/** Every built style (prompts.ts ENABLED_TEMPLATES lists the same ids). */
const STYLES = TemplateId.options;

/**
 * "Let AI choose": what each style suits. The planner reads these lines; the keyword list
 * below is the free, deterministic fallback when it gives no (or an unknown) style.
 */
export const STYLE_GUIDE: Record<TemplateId, string> = {
  'flat-cartoon':
    'bright flat illustrations; school lessons for kids and teens, nature and science basics, everyday money habits (saving, budgeting, interest)',
  chalkboard: 'a teacher at a chalkboard; maths, formulas, grammar, science lessons, exam topics',
  documentary:
    'real photos on paper, like a documentary; history, news, famous people, places and countries, real-world money stories (companies, crashes, scams)',
  'bold-dark': 'punchy dark style; markets, investing, business, tech, AI, crypto, hard facts',
  'clean-light': 'calm and minimal; health, wellbeing, how-to and anything else',
};

/** First match wins, so the more specific groups come first. */
const KEYWORDS: [TemplateId, RegExp][] = [
  [
    'chalkboard',
    /\b(math|maths|algebra|geometry|equation|formula|theorem|pythagoras|fraction|calculus|grammar|tense|exam|physics|chemistry|periodic|ganit)\w*/i,
  ],
  [
    'documentary',
    /\b(history|historic|war|empire|king|queen|revolution|ancient|civili[sz]ation|itihas|news|famous|biography|life of|story of|who was|founder|country|countries|city|cities|village|silk road|harappa|mughal|independence|scam|crash|bubble|richest|billionaire|company|companies|bankrupt|recession|great depression)\w*/i,
  ],
  [
    'bold-dark',
    /\b(stock|share market|market|invest|crypto|bitcoin|blockchain|startup|business|ai\b|artificial intelligence|tech|software|economy|gdp|mutual fund|index fund|trading)\w*/i,
  ],
  [
    'flat-cartoon',
    /\b(sav(e|ing)|budget|piggy|pocket money|compound|interest|money|paisa|paise|rupee|rupaye|bachat|kids?|child|school|lesson|plant|photosynthesis|animal|bee|sun|rain|water|sky|planet|space|recycl|nature|seed|tree)\w*/i,
  ],
];

/** The free fallback: picks a style from the topic or notes text by keyword. */
export function styleFromText(text: string): TemplateId {
  for (const [id, re] of KEYWORDS) if (re.test(text)) return id;
  return 'clean-light';
}

/** Uses the planner's pick when it names a built style, otherwise the keyword fallback. */
export function resolveStyle(picked: string | undefined, text: string): TemplateId {
  const id = picked?.trim().toLowerCase();
  if (id && (STYLES as readonly string[]).includes(id)) return id as TemplateId;
  return styleFromText(text);
}

/** Planner rules added only when the user chose "Let AI choose". */
export function styleRules(): string[] {
  return [
    '- style: also return a top-level "style" field naming the video style that best fits the topic and audience. One of:',
    ...STYLES.map((id) => `  - ${id}: ${STYLE_GUIDE[id]}`),
  ];
}
