import type { RenderInput } from '@autozenly/core';

type GalleryScene = Pick<RenderInput['scenes'][number], 'visual'> & { id: string };

/** One scene per component, with long-ish labels, for checking layouts in Studio and stills. */
const SCENES: GalleryScene[] = [
  { id: 'title_card', visual: { type: 'title_card', text: ['Why is the sky blue?'] } },
  {
    id: 'big_statement',
    visual: { type: 'big_statement', text: ['Sunlight holds', 'every color'] },
  },
  {
    id: 'bullet_list',
    visual: {
      type: 'bullet_list',
      items: [
        { label: 'Light hits air molecules' },
        { label: 'Short blue waves scatter most' },
        { label: 'Red and yellow pass through' },
      ],
    },
  },
  {
    id: 'numbered_steps',
    visual: {
      type: 'numbered_steps',
      text: ['Make cold brew'],
      items: [
        { label: 'Grind the beans coarsely' },
        { label: 'Stir them into cold water' },
        { label: 'Steep in the fridge for 16 hours' },
        { label: 'Strain through a paper filter' },
        { label: 'Dilute one to one and serve' },
      ],
    },
  },
  {
    id: 'process_flow',
    visual: {
      type: 'process_flow',
      items: [
        { label: 'Sunlight enters the air', icon: 'sun' },
        { label: 'Molecules scatter blue light', icon: 'atom' },
        { label: 'Blue reaches your eyes', icon: 'eye' },
      ],
    },
  },
  {
    id: 'comparison',
    visual: {
      type: 'comparison',
      text: ['Noon', 'Sunset'],
      left: [
        { label: 'Short path through air', icon: 'arrow-down' },
        { label: 'Blue sky overhead', icon: 'cloud-sun' },
      ],
      right: [
        { label: 'Long path through air', icon: 'move-horizontal' },
        { label: 'Red and orange glow', icon: 'sunset' },
      ],
    },
  },
  {
    id: 'icon_grid',
    visual: {
      type: 'icon_grid',
      text: ['Where you see scattering'],
      items: [
        { label: 'Blue skies', icon: 'cloud-sun' },
        { label: 'Red sunsets', icon: 'sunset' },
        { label: 'Hazy mountains', icon: 'mountain' },
        { label: 'Blue oceans', icon: 'waves' },
        { label: 'White clouds', icon: 'cloud' },
        { label: 'Not-an-icon fallback', icon: 'definitely-not-real' },
      ],
    },
  },
  {
    id: 'timeline',
    visual: {
      type: 'timeline',
      text: ['Who figured it out'],
      items: [
        { label: 'Tyndall shows light scattering', value: 1859 },
        { label: 'Rayleigh explains the blue sky', value: 1871 },
        { label: 'Einstein refines the math', value: 1910 },
      ],
    },
  },
  {
    id: 'big_number',
    visual: {
      type: 'big_number',
      text: ['Blue light scatters about'],
      unit: 'x',
      items: [{ label: 'more than red light', value: 5.5 }],
    },
  },
  {
    id: 'bar_chart',
    visual: {
      type: 'bar_chart',
      text: ['Scattering by color'],
      unit: '%',
      items: [
        { label: 'Violet', value: 100 },
        { label: 'Blue', value: 77 },
        { label: 'Green', value: 47 },
        { label: 'Red', value: 18 },
      ],
    },
  },
  {
    id: 'quote',
    visual: {
      type: 'quote',
      text: ['The sky is the daily bread of the eyes.', 'Ralph Waldo Emerson'],
    },
  },
  {
    id: 'closing_cta',
    visual: { type: 'closing_cta', text: ['You are seeing', 'scattered sunlight'] },
  },
];

export const GALLERY_SCENE_FRAMES = 75;

export const GALLERY: RenderInput = {
  fps: 30,
  width: 1080,
  height: 1920,
  templateId: 'clean-light',
  totalFrames: SCENES.length * GALLERY_SCENE_FRAMES,
  scenes: SCENES.map((s, i) => ({
    ...s,
    fromFrame: i * GALLERY_SCENE_FRAMES,
    durationFrames: GALLERY_SCENE_FRAMES,
    audioKey: '',
    cues: [],
  })),
  captions: [],
};

const LONG_WORDS =
  'Scattered sunlight reaches every corner of the wide open sky above us all today'.split(' ');

/** Words of normal length, cut to exactly `n` characters, so the layout sees a worst case. */
function longText(n: number): string {
  let s = '';
  for (let i = 0; s.length < n; i++) s += `${LONG_WORDS[i % LONG_WORDS.length]} `;
  return s.slice(0, n).trim();
}

/**
 * The gallery with every label and line at its schema maximum (40 / 60 characters) and every list
 * at its largest allowed size, to check that no layout overflows into the caption zone.
 */
export const GALLERY_STRESS: RenderInput = {
  ...GALLERY,
  scenes: GALLERY.scenes.map((scene) => {
    const v = scene.visual;
    const maxItems: Record<string, number> = {
      bullet_list: 5,
      numbered_steps: 5,
      process_flow: 4,
      icon_grid: 6,
      timeline: 5,
      bar_chart: 5,
      big_number: 1,
    };
    const stretch = (list: typeof v.items, n: number) =>
      list?.length
        ? Array.from({ length: n }, (_, i) => ({
            ...(list[i % list.length] as NonNullable<typeof list>[number]),
            label: longText(40),
          }))
        : list;
    return {
      ...scene,
      visual: {
        ...v,
        text: v.text?.map(() => longText(v.type === 'comparison' ? 24 : 60)),
        items: stretch(v.items, maxItems[v.type] ?? v.items?.length ?? 0),
        left: stretch(v.left, 3),
        right: stretch(v.right, 3),
        ...(v.unit ? { unit: 'km/h' } : {}),
      },
    };
  }),
};

/** Real-world headline text that used to shrink or clip: long two-line statements and titles. */
const TEXT_SCENES: GalleryScene[] = [
  {
    id: 'statement_long',
    visual: {
      type: 'big_statement',
      text: ['Your morning coffee has more caffeine', 'than a can of energy drink'],
    },
  },
  {
    id: 'closing_long',
    visual: {
      type: 'closing_cta',
      text: ['Follow for a new science fact', 'every single day of the week'],
    },
  },
  {
    id: 'title_max',
    visual: {
      type: 'title_card',
      text: ['Why do cats always land on their feet when they fall down?'],
    },
  },
  {
    id: 'comparison_titles',
    visual: {
      type: 'comparison',
      text: ['Renting an apartment', 'Buying a house'],
      left: [
        { label: 'Lower upfront cost', icon: 'wallet' },
        { label: 'Easy to move', icon: 'truck' },
      ],
      right: [
        { label: 'Builds equity', icon: 'trending-up' },
        { label: 'Stable payments', icon: 'house' },
      ],
    },
  },
];

export const GALLERY_TEXT: RenderInput = {
  ...GALLERY,
  totalFrames: TEXT_SCENES.length * GALLERY_SCENE_FRAMES,
  scenes: TEXT_SCENES.map((s, i) => ({
    ...s,
    fromFrame: i * GALLERY_SCENE_FRAMES,
    durationFrames: GALLERY_SCENE_FRAMES,
    audioKey: '',
    cues: [],
  })),
};
