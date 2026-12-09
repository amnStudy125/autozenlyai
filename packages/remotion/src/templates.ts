/** Design tokens. Components read colors, fonts and caption style only from here. */
export type Template = {
  id: string;
  /** Solid page color (also used where a component needs "the background" as a fill). */
  bg: string;
  /** What fills the frame behind the scenes: a color, or a gradient / texture over `bg`. */
  surface: string;
  fg: string;
  muted: string;
  accent: string;
  /** Text and icons drawn on an accent fill. */
  onAccent: string;
  /** Text drawn on a muted fill (e.g. the left comparison title). */
  onMuted: string;
  card: string;
  cardBorder: string;
  /** CSS border style for cards: solid, or dashed for a hand-drawn look. */
  borderStyle: 'solid' | 'dashed';
  fontDisplay: string;
  fontBody: string;
  /**
   * Numerals (step numbers, years, chart values, big numbers): a sturdy face with clear digits.
   * Usually the display font; Chalkboard uses Kalam because Caveat's digits are thin.
   */
  fontNumeric: string;
  /** Size multiplier for numerals, for numeric fonts with small glyphs (1 for Inter). */
  numericScale: number;
  displayWeight: number;
  /** Width of one character relative to the font size, for the display font (sizing estimates). */
  displayCharWidth: number;
  radius: number;
  /**
   * Flat Cartoon: scenes sit on a drawn landscape (not a picture), and statement scenes get a
   * big illustration.
   */
  cartoon?: boolean;
  /**
   * Documentary: scenes sit on paper with film grain; statement scenes show the scene photo as a
   * cut-out card (or a map for place names) with hand-drawn marks.
   */
  documentary?: boolean;
  /** Laid over a background picture so the template's text stays readable on it. */
  imageScrim: string;
  caption: {
    bg: string;
    fg: string;
    highlight: string;
    uppercase: boolean;
    size: number;
    shadow: string;
    /**
     * How words come in: "pop" (each word pops up inside the pill as it is spoken) or "box" (no
     * pill; the spoken word sits in a highlight-colored box). Hook lines always "slam" in.
     */
    style: 'pop' | 'box';
    /** Text color on the highlight box ("box" style). */
    onHighlight: string;
  };
};

/**
 * Hindi (Devanagari) text falls through to Noto Sans Devanagari: the bundled fonts have no
 * Devanagari letters, and the cloud worker image installs Noto (fonts-noto-core).
 */
const DEVANAGARI = "'Noto Sans Devanagari'";
const SANS = `'Inter', ${DEVANAGARI}, 'Helvetica Neue', Arial, sans-serif`;
const GROTESK = `'Space Grotesk', 'Inter', ${DEVANAGARI}, 'Helvetica Neue', Arial, sans-serif`;
const CHALK = `'Caveat', 'Kalam', ${DEVANAGARI}, 'Comic Sans MS', cursive`;
const HAND = `'Kalam', ${DEVANAGARI}, 'Comic Sans MS', cursive`;
/** System serif (Georgia on Mac, DejaVu Serif on the Linux worker): nothing to bundle. */
const SERIF = `Georgia, 'DejaVu Serif', ${DEVANAGARI}, 'Times New Roman', serif`;
export const TYPEWRITER = `'Courier New', 'DejaVu Sans Mono', ${DEVANAGARI}, monospace`;

export const TEMPLATES: Record<string, Template> = {
  documentary: {
    id: 'documentary',
    bg: '#F2EBDD',
    surface: '#F2EBDD',
    fg: '#221E1A',
    muted: '#6B6157',
    accent: '#B23A2E',
    onAccent: '#FFFFFF',
    onMuted: '#FFFFFF',
    card: '#FBF7EE',
    cardBorder: '#D9CDB8',
    borderStyle: 'solid',
    fontDisplay: SERIF,
    fontBody: SANS,
    fontNumeric: SERIF,
    numericScale: 1,
    displayWeight: 700,
    displayCharWidth: 0.55,
    radius: 6,
    documentary: true,
    // Photos behind list and chart scenes sit under warm paper, so the text stays readable.
    imageScrim:
      'linear-gradient(180deg, rgba(242,235,221,0.55) 0%, rgba(242,235,221,0.88) 26%, rgba(242,235,221,0.92) 50%, rgba(242,235,221,0.88) 72%, rgba(242,235,221,0.6) 100%)',
    caption: {
      bg: '#221E1A',
      fg: '#FBF7EE',
      highlight: '#F2C14E',
      uppercase: false,
      size: 58,
      shadow: '0 8px 24px rgba(34,30,26,0.25)',
      // A dark pill: plain words on light paper need a backing to stay readable.
      style: 'pop',
      onHighlight: '#221E1A',
    },
  },
  'flat-cartoon': {
    id: 'flat-cartoon',
    bg: '#FFF6E5',
    surface: '#FFF6E5',
    fg: '#1E2A3A',
    muted: '#4B5563',
    accent: '#C2410C',
    onAccent: '#FFFFFF',
    onMuted: '#FFFFFF',
    card: '#FFFFFF',
    cardBorder: '#F1D9B5',
    borderStyle: 'solid',
    fontDisplay: SANS,
    fontBody: SANS,
    fontNumeric: SANS,
    numericScale: 1,
    displayWeight: 900,
    displayCharWidth: 0.58,
    radius: 44,
    cartoon: true,
    imageScrim: 'transparent',
    caption: {
      bg: '#1E2A3A',
      fg: '#FFFFFF',
      highlight: '#FFC53D',
      uppercase: false,
      size: 60,
      shadow: '0 10px 0 rgba(30,42,58,0.18)',
      style: 'pop',
      onHighlight: '#1E2A3A',
    },
  },
  'clean-light': {
    id: 'clean-light',
    bg: '#F7F6F2',
    surface: '#F7F6F2',
    fg: '#15171A',
    muted: '#5B6068',
    accent: '#2B66F6',
    onAccent: '#FFFFFF',
    onMuted: '#FFFFFF',
    card: '#FFFFFF',
    cardBorder: '#E4E2DC',
    borderStyle: 'solid',
    fontDisplay: SANS,
    fontBody: SANS,
    fontNumeric: SANS,
    numericScale: 1,
    displayWeight: 800,
    displayCharWidth: 0.56,
    radius: 36,
    // Light band where the text sits; the picture shows clearly above and below it.
    imageScrim:
      'linear-gradient(180deg, rgba(247,246,242,0.10) 0%, rgba(247,246,242,0.80) 30%, rgba(247,246,242,0.86) 50%, rgba(247,246,242,0.80) 70%, rgba(247,246,242,0.20) 100%)',
    caption: {
      bg: 'rgba(255,255,255,0.94)',
      fg: '#15171A',
      highlight: '#2B66F6',
      uppercase: false,
      size: 60,
      // A thin dark ring keeps the white pill's edge visible over near-white photos.
      shadow: '0 0 0 2px rgba(21,23,26,0.18), 0 8px 30px rgba(0,0,0,0.22)',
      style: 'pop',
      onHighlight: '#FFFFFF',
    },
  },
  'bold-dark': {
    id: 'bold-dark',
    bg: '#0D0E12',
    surface: 'radial-gradient(120% 70% at 50% 0%, #1C1F2A 0%, #0D0E12 60%), #0D0E12',
    fg: '#FFFFFF',
    muted: '#9AA0AE',
    accent: '#D4FF3F',
    onAccent: '#0D0E12',
    onMuted: '#0D0E12',
    card: '#181A22',
    cardBorder: '#2B2F3B',
    borderStyle: 'solid',
    fontDisplay: GROTESK,
    fontBody: SANS,
    fontNumeric: GROTESK,
    numericScale: 1,
    displayWeight: 700,
    displayCharWidth: 0.58,
    radius: 20,
    imageScrim:
      'linear-gradient(180deg, rgba(13,14,18,0.25) 0%, rgba(13,14,18,0.82) 28%, rgba(13,14,18,0.88) 50%, rgba(13,14,18,0.82) 70%, rgba(13,14,18,0.40) 100%)',
    caption: {
      bg: 'rgba(13,14,18,0.88)',
      fg: '#FFFFFF',
      highlight: '#D4FF3F',
      uppercase: true,
      size: 58,
      shadow: '0 8px 30px rgba(0,0,0,0.45)',
      style: 'box',
      onHighlight: '#0D0E12',
    },
  },
  chalkboard: {
    id: 'chalkboard',
    bg: '#22382D',
    // Board green with a soft vignette and faint chalk dust.
    surface:
      'radial-gradient(circle at 20% 15%, rgba(255,255,255,0.06) 0, rgba(255,255,255,0) 35%), radial-gradient(circle at 80% 70%, rgba(255,255,255,0.05) 0, rgba(255,255,255,0) 40%), radial-gradient(130% 90% at 50% 45%, #2A4536 0%, #1B2E24 100%), #22382D',
    fg: '#F4F1E6',
    muted: '#B8C6B6',
    accent: '#F7D86A',
    onAccent: '#1B2E24',
    onMuted: '#1B2E24',
    card: 'rgba(255,255,255,0.05)',
    cardBorder: 'rgba(244,241,230,0.55)',
    borderStyle: 'dashed',
    fontDisplay: CHALK,
    fontBody: HAND,
    fontNumeric: HAND,
    numericScale: 1.2,
    displayWeight: 700,
    displayCharWidth: 0.42,
    radius: 18,
    imageScrim:
      'linear-gradient(180deg, rgba(27,46,36,0.35) 0%, rgba(27,46,36,0.84) 28%, rgba(27,46,36,0.90) 50%, rgba(27,46,36,0.84) 70%, rgba(27,46,36,0.45) 100%)',
    caption: {
      bg: 'rgba(20,34,27,0.90)',
      fg: '#F4F1E6',
      highlight: '#F7D86A',
      uppercase: false,
      size: 62,
      shadow: '0 8px 30px rgba(0,0,0,0.35)',
      style: 'pop',
      onHighlight: '#14221B',
    },
  },
};

export const TEMPLATE_IDS = Object.keys(TEMPLATES);

/** Unknown ids fall back to Clean Light. */
export function getTemplate(id: string): Template {
  return TEMPLATES[id] ?? (TEMPLATES['clean-light'] as Template);
}

/** 1080×1920 safe zone: nothing important in the top 12% or bottom 20%. */
export const SAFE = { top: 230, bottom: 384, side: 80 };
