/** Copy and pictures for the homepage, taken from the approved Claude Design homepage. */

const img = (name: string) => `/home/${name}.webp`;

export const SHOWCASE = (
  [
    ['compound-interest', 'Compound interest', 'Clean Light'],
    ['sky-blue', 'Why the sky is blue', 'Bold Dark'],
    ['pythagoras', 'Pythagoras', 'Chalkboard'],
    ['vaccines', 'How vaccines work', 'Clean Light'],
    ['chatgpt', 'How ChatGPT thinks', 'Bold Dark'],
    ['supply-demand', 'Supply and demand', 'Chalkboard'],
    ['index-funds', 'Index funds', 'Clean Light'],
    ['french-revolution', 'French Revolution', 'Bold Dark'],
    ['photosynthesis', 'Photosynthesis', 'Chalkboard'],
    ['sleep-better', 'Sleep better', 'Clean Light'],
    ['brain-sleep', 'Your brain on sleep', 'Bold Dark'],
    ['water-cycle', 'The water cycle', 'Chalkboard'],
    ['black-holes', 'Black holes', 'Clean Light'],
    ['inflation', 'Inflation', 'Bold Dark'],
    ['focus-habits', '3 habits of focus', 'Bold Dark'],
  ] as [string, string, string][]
).map(([file, label, tpl]) => ({ img: img(file), label, tpl }));

export const WAVE = [
  30, 52, 74, 46, 88, 60, 38, 70, 94, 56, 42, 80, 64, 34, 58, 86, 48, 72, 40, 66, 90, 50, 36, 62,
  78, 44, 54, 30,
];

export const TEMPLATES = [
  {
    name: 'Clean Light',
    desc: 'Calm and minimal. Made for teaching.',
    img: img('compound-interest'),
    bg: '#ECEEF2',
    alt: 'Clean Light template explaining compound interest',
  },
  {
    name: 'Bold Dark',
    desc: 'Punchy facts, finance and tech.',
    img: img('brain-sleep'),
    bg: '#1A1B21',
    alt: 'Bold Dark template about sleep and memory',
  },
  {
    name: 'Chalkboard',
    desc: 'A friendly teacher at the board.',
    img: img('photosynthesis'),
    bg: '#22302A',
    alt: 'Chalkboard template explaining photosynthesis',
  },
];

export const USE_CASES = [
  {
    title: 'Educators',
    img: img('use-educators'),
    alt: "A teacher's desk with lesson notes and a phone playing a chalkboard explainer video",
    desc: 'Paste your lesson notes and get a short explainer that keeps your facts. Teach beyond the classroom.',
  },
  {
    title: 'Knowledge creators',
    img: img('use-creators'),
    alt: "A creator's desk at night with a monitor showing a grid of vertical explainer videos",
    desc: 'Run a faceless facts, finance or science channel without filming or editing. Post daily, keep one look.',
  },
  {
    title: 'Brands and startups',
    img: img('use-brands'),
    alt: 'A laptop in a bright office showing a product explainer with a three-step flow',
    desc: 'Explain a feature, a concept or how your product works, in a format people actually watch.',
  },
];

export const ROADMAP = [
  {
    when: 'Now',
    title: 'Explainer videos from any idea',
    desc: 'Storyboard, voiceover, motion graphics, synced captions and music. In private beta.',
  },
  {
    when: 'Next',
    title: 'Post to Instagram automatically',
    desc: 'Connect your account, publish a Reel in one click, or schedule a week ahead.',
  },
  {
    when: 'Then',
    title: 'TikTok, YouTube Shorts and your brand kit',
    desc: 'More platforms, plus your logo, colors and fonts on every video.',
  },
  {
    when: 'Later',
    title: 'More languages and AI scenes',
    desc: 'Nepali and Hindi voices and captions, and AI-generated clips for standout hooks.',
  },
];

export const FAQ = [
  {
    q: 'Do I need any editing skills?',
    a: 'No. You write or approve the storyboard; AutoZenly handles voice, animation, captions, music and rendering.',
  },
  {
    q: 'How long are the videos?',
    a: 'Choose 30, 60 or 90 seconds. Every video is vertical 1080×1920, ready for Reels, Shorts and TikTok.',
  },
  {
    q: 'Can I use my own notes?',
    a: 'Yes. Paste lesson notes or an article and AutoZenly builds the explainer from your facts.',
  },
  {
    q: 'Can I change the video after it is made?',
    a: 'Yes. Edit any scene directly or ask for changes in plain words. Only the changed scenes re-render.',
  },
  {
    q: 'What does it cost?',
    a: 'AutoZenly is free during the private beta. Pricing will be announced before public launch.',
  },
];
