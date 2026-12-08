/**
 * Content for the public site's pages that don't have their full design yet.
 * Each one renders with the shared header and footer (see app/site-page.tsx) and is
 * replaced by its own designed page in a later step of the site plan.
 */

export interface SitePageContent {
  /** Browser tab and search title, without the " · AutoZenly" suffix. */
  title: string;
  description: string;
  eyebrow: string;
  heading: string;
  lead: string;
  points: readonly { title: string; desc: string; href?: string }[];
}

export const SITE_PAGES = {
  features: {
    title: 'Features',
    description:
      'Everything AutoZenly does to turn a topic or notes into a finished 9:16 explainer video.',
    eyebrow: 'Features',
    heading: 'From idea to finished explainer',
    lead: 'AutoZenly writes the script, voices it, animates every scene and syncs the captions, ready for Reels, Shorts and TikTok.',
    points: [
      {
        title: 'AI storyboard',
        desc: 'A scene-by-scene plan from a topic or your notes, which you can edit before spending any voice credits.',
      },
      {
        title: 'Voice and captions',
        desc: 'Natural voiceover with word-timed captions placed inside the safe zone.',
      },
      {
        title: 'Motion graphics',
        desc: 'Title cards, comparisons, process flows, charts and lists, animated in one consistent look.',
      },
    ],
  },
  'how-it-works': {
    title: 'How it works',
    description: 'Idea, storyboard, generate, post: how AutoZenly makes an explainer video.',
    eyebrow: 'How it works',
    heading: 'Four steps, a few minutes',
    lead: 'Type a topic, review the storyboard, press Generate, then download a 1080x1920 MP4.',
    points: [
      {
        title: '1. Idea',
        desc: 'A topic, your lesson notes, or a broad subject to brainstorm from.',
      },
      {
        title: '2. Storyboard',
        desc: 'Read and edit every scene, or ask for changes in plain words.',
      },
      {
        title: '3. Generate and post',
        desc: 'Voice, motion, captions and music are rendered into one MP4 you can post anywhere.',
      },
    ],
  },
  templates: {
    title: 'Templates',
    description: 'Clean Light, Bold Dark and Chalkboard: the looks every AutoZenly video can use.',
    eyebrow: 'Templates',
    heading: 'Pick a look, every scene follows it',
    lead: 'Each template sets fonts, colours, captions and transitions so the whole video feels designed.',
    points: [
      { title: 'Clean Light', desc: 'Calm and minimal, made for teaching and edtech.' },
      { title: 'Bold Dark', desc: 'Punchy headlines for facts, finance and hooks.' },
      { title: 'Chalkboard', desc: 'A friendly hand-drawn teacher style.' },
    ],
  },
  pricing: {
    title: 'Pricing',
    description: 'AutoZenly is in private beta and free for invited users. Paid plans come later.',
    eyebrow: 'Pricing',
    heading: 'Free during the private beta',
    lead: 'Invited beta users make videos at no cost while we finish the product. Paid plans will be announced before launch.',
    points: [
      { title: 'Beta', desc: 'Free for invited users, with a daily video limit.' },
      {
        title: 'Creator and Team plans',
        desc: 'Coming at launch. Join the waitlist to hear first.',
      },
      {
        title: 'Affiliates',
        desc: 'Coming soon. Planned: 25% recurring commission on paid plans.',
        href: '/affiliates',
      },
    ],
  },
  'use-cases': {
    title: 'Use cases',
    description: 'Who AutoZenly is for: teachers, creators, marketers and finance explainers.',
    eyebrow: 'Use cases',
    heading: 'Explainers for every audience',
    lead: 'Short vertical explainers that teach one idea clearly, for the people who make them most.',
    points: [
      {
        title: 'Teachers & courses',
        desc: 'Turn lesson notes into short revision videos.',
        href: '/use-cases/teachers',
      },
      {
        title: 'Creators',
        desc: 'Post a daily Reel or Short without filming.',
        href: '/use-cases/creators',
      },
      {
        title: 'Marketing & SaaS',
        desc: 'Explain a feature or a product in 30 seconds.',
        href: '/use-cases/marketing',
      },
      {
        title: 'Finance & facts',
        desc: 'Make numbers and concepts easy to follow.',
        href: '/use-cases/finance',
      },
    ],
  },
  'use-cases/teachers': {
    title: 'For teachers and course creators',
    description: 'Turn lesson notes into short explainer videos your students actually watch.',
    eyebrow: 'Use case · Teachers',
    heading: 'Lesson notes in, revision videos out',
    lead: 'Paste your notes and AutoZenly keeps your facts, splits them into scenes and voices them clearly.',
    points: [
      {
        title: 'Keeps your facts',
        desc: 'Notes mode follows what you wrote instead of inventing new content.',
      },
      { title: 'Chalkboard look', desc: 'A friendly classroom style that suits younger learners.' },
      { title: 'Short and focused', desc: 'One idea per video, 30 to 90 seconds.' },
    ],
  },
  'use-cases/creators': {
    title: 'For creators',
    description: 'Post daily explainer Reels, Shorts and TikToks without filming or editing.',
    eyebrow: 'Use case · Creators',
    heading: 'A daily explainer without filming',
    lead: 'Pick a topic, check the storyboard and post a finished vertical video the same day.',
    points: [
      { title: 'Hook first', desc: 'Every storyboard opens with a hook in the first seconds.' },
      { title: 'Captions on', desc: 'Word-timed captions for viewers who watch on mute.' },
      { title: 'Ready for every app', desc: '1080x1920 MP4 for Reels, Shorts and TikTok.' },
    ],
  },
  'use-cases/marketing': {
    title: 'For marketing and SaaS teams',
    description: 'Explain a product, a feature or a pricing change in a 30-second video.',
    eyebrow: 'Use case · Marketing',
    heading: 'Explain your product in 30 seconds',
    lead: 'Turn a feature brief or release note into a clear explainer for social, docs or onboarding.',
    points: [
      { title: 'From your brief', desc: 'Paste the brief and get a scene plan you can edit.' },
      { title: 'On-brand looks', desc: 'Templates now; brand kits are on the roadmap.' },
      {
        title: 'Fast revisions',
        desc: 'Ask for changes in plain words and keep the last 20 versions.',
      },
    ],
  },
  'use-cases/finance': {
    title: 'For finance and fact explainers',
    description:
      'Make money topics and numbers easy to follow with animated charts and comparisons.',
    eyebrow: 'Use case · Finance',
    heading: 'Numbers people can follow',
    lead: 'Counters, charts and side-by-side comparisons turn dense topics into a clear story.',
    points: [
      { title: 'Charts and counters', desc: 'Numbers animate in time with the voice.' },
      { title: 'Comparisons', desc: 'Side-by-side scenes for this-versus-that topics.' },
      { title: 'Bold Dark look', desc: 'High-contrast headlines made for finance content.' },
    ],
  },
  roadmap: {
    title: 'Roadmap',
    description: 'What AutoZenly is building now, next and later.',
    eyebrow: 'Roadmap',
    heading: 'Now, next, later',
    lead: 'We build in small steps and share progress openly. No dates are promised.',
    points: [
      { title: 'Now', desc: 'Private beta: live videos, sign-in, video quality improvements.' },
      { title: 'Next', desc: 'Instagram publishing and scheduling.' },
      { title: 'Later', desc: 'AI pictures and clips, brand kits, team plans.' },
    ],
  },
  changelog: {
    title: 'Changelog',
    description: 'Recent updates to AutoZenly.',
    eyebrow: 'Changelog',
    heading: 'What changed recently',
    lead: 'A short log of what we shipped during the private beta.',
    points: [
      {
        title: 'December 2026',
        desc: 'Google sign-in for beta users, live voice and captions in the cloud.',
      },
      {
        title: 'November 2026',
        desc: 'Storyboard editor, revision chat, three templates, background music.',
      },
      { title: 'Coming up', desc: 'See the roadmap for what is next.', href: '/roadmap' },
    ],
  },
  'compare/invideo': {
    title: 'AutoZenly vs InVideo',
    description: 'How AutoZenly compares with InVideo for short explainer videos.',
    eyebrow: 'Compare',
    heading: 'AutoZenly vs InVideo',
    lead: 'InVideo is a broad video editor with stock footage. AutoZenly focuses on motion-graphics explainers for one idea at a time.',
    points: [
      {
        title: 'Explainers first',
        desc: 'Scenes are built for teaching: flows, comparisons, charts and lists.',
      },
      {
        title: 'Storyboard before credits',
        desc: 'Review and edit every scene before voice credits are spent.',
      },
      {
        title: 'Full comparison',
        desc: 'A detailed side-by-side table is coming in a later update.',
      },
    ],
  },
  'compare/pictory': {
    title: 'AutoZenly vs Pictory',
    description: 'How AutoZenly compares with Pictory for short explainer videos.',
    eyebrow: 'Compare',
    heading: 'AutoZenly vs Pictory',
    lead: 'Pictory turns articles into stock-footage videos. AutoZenly makes animated explainers with word-timed captions.',
    points: [
      { title: 'Animated scenes', desc: 'Motion graphics instead of stock clips.' },
      { title: 'Vertical by default', desc: 'Every video is 1080x1920 for short-form apps.' },
      {
        title: 'Full comparison',
        desc: 'A detailed side-by-side table is coming in a later update.',
      },
    ],
  },
  'compare/fliki': {
    title: 'AutoZenly vs Fliki',
    description: 'How AutoZenly compares with Fliki for short explainer videos.',
    eyebrow: 'Compare',
    heading: 'AutoZenly vs Fliki',
    lead: 'Fliki is strong at text-to-speech videos. AutoZenly pairs the voice with designed, animated explainer scenes.',
    points: [
      { title: 'Designed templates', desc: 'Every scene follows one consistent look.' },
      { title: 'Edit by chatting', desc: 'Ask for changes in plain words and compare versions.' },
      {
        title: 'Full comparison',
        desc: 'A detailed side-by-side table is coming in a later update.',
      },
    ],
  },
  examples: {
    title: 'Examples',
    description: 'Explainer videos made with AutoZenly.',
    eyebrow: 'Examples',
    heading: 'Videos made with AutoZenly',
    lead: 'A gallery of real videos is coming soon. Until then, see the samples on the homepage.',
    points: [
      { title: 'Why the sky is blue', desc: 'A 30-second science explainer in Clean Light.' },
      { title: 'Your brain on sleep', desc: 'A health explainer in Bold Dark.' },
      { title: 'Photosynthesis', desc: 'A biology lesson in Chalkboard.' },
    ],
  },
  blog: {
    title: 'Blog',
    description: 'Guides and ideas for making short explainer videos.',
    eyebrow: 'Blog',
    heading: 'Guides for better explainers',
    lead: 'Articles on hooks, pacing, captions and growing with short-form video are on the way.',
    points: [
      { title: 'Writing a hook', desc: 'How to earn the first two seconds.' },
      {
        title: 'One idea per video',
        desc: 'Why short explainers work best when they stay narrow.',
      },
      { title: 'Captions that help', desc: 'Readable captions for viewers on mute.' },
    ],
  },
  help: {
    title: 'Help & FAQ',
    description: 'Answers to common questions about AutoZenly.',
    eyebrow: 'Help',
    heading: 'Help and common questions',
    lead: 'Quick answers while the full help centre is being written.',
    points: [
      {
        title: 'How do I get access?',
        desc: 'AutoZenly is in private beta. Join the waitlist on the homepage.',
      },
      { title: 'What do I get?', desc: 'A 1080x1920 MP4 with voice, captions and music.' },
      { title: 'Need a hand?', desc: 'Write to us from the contact page.', href: '/contact' },
    ],
  },
  about: {
    title: 'About',
    description: 'Why we are building AutoZenly.',
    eyebrow: 'About',
    heading: 'Explaining things clearly, at scale',
    lead: 'AutoZenly helps teachers, creators and teams turn what they know into short videos people finish watching.',
    points: [
      { title: 'Clarity first', desc: 'Every design choice serves understanding.' },
      {
        title: 'You stay in control',
        desc: 'Review and edit the storyboard before anything is generated.',
      },
      {
        title: 'Built in the open',
        desc: 'See what we are working on in the roadmap.',
        href: '/roadmap',
      },
    ],
  },
  contact: {
    title: 'Contact',
    description: 'Get in touch with the AutoZenly team.',
    eyebrow: 'Contact',
    heading: 'Talk to us',
    lead: 'Questions, partnership ideas or feedback on the beta are welcome.',
    points: [
      {
        title: 'Beta access',
        desc: 'Join the waitlist on the homepage and we will invite you as spots open.',
      },
      { title: 'Partners', desc: 'Apply to the affiliate program.', href: '/affiliates' },
      { title: 'Feedback', desc: 'A contact form is coming soon.' },
    ],
  },
  privacy: {
    title: 'Privacy',
    description: 'How AutoZenly handles your data.',
    eyebrow: 'Privacy',
    heading: 'Privacy',
    lead: 'The full privacy policy will be published before public launch. In short: we only use your data to make your videos.',
    points: [
      { title: 'What we store', desc: 'Your account email, your projects and your videos.' },
      { title: 'What we never do', desc: 'We do not sell your data.' },
      { title: 'Questions', desc: 'Reach us from the contact page.', href: '/contact' },
    ],
  },
  terms: {
    title: 'Terms',
    description: 'Terms of use for AutoZenly.',
    eyebrow: 'Terms',
    heading: 'Terms of use',
    lead: 'The full terms will be published before public launch. During the beta, the service is provided as-is to invited users.',
    points: [
      { title: 'Beta service', desc: 'Features may change while we build.' },
      { title: 'Your content', desc: 'You own the videos you make.' },
      { title: 'Questions', desc: 'Reach us from the contact page.', href: '/contact' },
    ],
  },
} as const satisfies Record<string, SitePageContent>;

export type SitePageSlug = keyof typeof SITE_PAGES;
