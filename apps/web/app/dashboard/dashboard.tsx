'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DASHBOARD_TO_EDITOR_TEMPLATE } from '../../lib/editor-content';
import { DashboardShell, Svg } from './shell';

const Chevron = () => (
  <Svg size={14} width={2} stroke="#6B6B66">
    <path d="m6 9 6 6 6-6" />
  </Svg>
);

const MODES = [
  {
    id: 'topic',
    label: 'Topic',
    ph: 'e.g. How compound interest works, explained for beginners',
    cta: 'Write storyboard',
  },
  {
    id: 'notes',
    label: 'Paste notes',
    ph: 'Paste your lesson notes or article text here. We keep your facts and turn them into scenes.',
    cta: 'Write storyboard',
  },
  {
    id: 'brainstorm',
    label: 'Brainstorm',
    ph: 'Give a broad subject, e.g. personal finance, and get 6 video ideas',
    cta: 'Get 6 ideas',
  },
] as const;

// Dashboard template ids → the editor's template ids.
const TEMPLATES = [
  {
    id: 'clean',
    name: 'Clean Light',
    desc: 'Calm, minimal, edtech',
    dot: '#2F6FEB',
    img: '/home/compound-interest.webp',
    alt: 'Clean Light template: a process flow explaining compound interest on an off-white background',
  },
  {
    id: 'bold',
    name: 'Bold Dark',
    desc: 'Punchy facts and finance',
    dot: '#B5F23D',
    img: '/home/brain-sleep.webp',
    alt: 'Bold Dark template: large white and lime headline about sleep on a charcoal background',
  },
  {
    id: 'chalk',
    name: 'Chalkboard',
    desc: 'Friendly teacher style',
    dot: '#F2C94C',
    img: '/home/photosynthesis.webp',
    alt: 'Chalkboard template: hand-drawn diagram of photosynthesis on a green chalkboard',
  },
] as const;

type Kind = 'ready' | 'rendering' | 'draft' | 'failed';
type Card = {
  title: string;
  meta: string;
  img: string;
  status: string;
  length: string;
  kind: Kind;
  step?: string;
  pct?: number;
  /** Link to the finished video (real projects only). */
  href?: string;
};

type SavedProject = {
  id: string;
  slug: string | null;
  title: string;
  status: 'running' | 'done' | 'failed' | 'draft';
  durationSec: number;
  version: number;
  updatedAt: string;
};

function clock(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** Turns a project saved in the database into a card. */
function toCard(p: SavedProject): Card {
  const kind: Kind =
    p.status === 'done' ? 'ready' : p.status === 'running' ? 'rendering' : p.status;
  const label = { ready: 'Ready', rendering: 'In progress', draft: 'Draft', failed: 'Failed' }[
    kind
  ];
  return {
    title: p.title,
    meta: `v${p.version} · ${new Date(p.updatedAt).toLocaleString()}`,
    img: '/home/compound-interest.webp',
    status: label,
    length: clock(p.durationSec),
    kind,
    href: kind === 'ready' && p.slug ? `/api/projects/${p.slug}/video` : undefined,
  };
}

const PROJECTS: Card[] = [
  {
    title: 'How compound interest works',
    meta: 'Clean Light · Edited 2h ago',
    img: '/dash/compound-interest.webp',
    status: 'Ready',
    length: '0:58',
    kind: 'ready',
  },
  {
    title: 'The water cycle',
    meta: 'Chalkboard · Edited 3h ago',
    img: '/home/water-cycle.webp',
    status: 'Rendering',
    length: '1:12',
    kind: 'rendering',
    step: 'Rendering scenes',
    pct: 68,
  },
  {
    title: 'What is a black hole?',
    meta: 'Clean Light · Edited yesterday',
    img: '/home/black-holes.webp',
    status: 'Ready',
    length: '0:45',
    kind: 'ready',
  },
  {
    title: 'Inflation, explained',
    meta: 'Bold Dark · Edited yesterday',
    img: '/home/inflation.webp',
    status: 'Draft',
    length: '1:00',
    kind: 'draft',
  },
  {
    title: 'How AI models learn',
    meta: 'Clean Light · Edited 2 days ago',
    img: '/dash/ai-models.webp',
    status: 'Ready',
    length: '1:28',
    kind: 'ready',
  },
  {
    title: '3 habits of focus',
    meta: 'Bold Dark · Edited 3 days ago',
    img: '/dash/focus-habits.webp',
    status: 'Failed',
    length: '0:32',
    kind: 'failed',
  },
];
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'ready', label: 'Ready' },
  { id: 'rendering', label: 'In progress' },
  { id: 'draft', label: 'Drafts' },
] as const;

const STEPS = [
  ['Idea', 'A topic, your notes, or brainstorm with AI'],
  ['Storyboard', "Review every scene's script and visual"],
  ['Generate', 'Voice, motion graphics, captions, music'],
  ['Export', 'A 1080×1920 MP4, ready to post'],
];
const TRY = [
  'How vaccines train your immune system',
  'Why the sky is blue',
  'What is an index fund?',
  'How large language models work',
];

function greeting(d: Date) {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function Dashboard() {
  const [mode, setMode] = useState<(typeof MODES)[number]['id']>('topic');
  const [length, setLength] = useState(60);
  const [template, setTemplate] = useState<(typeof TEMPLATES)[number]['id']>('clean');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [idea, setIdea] = useState('');
  // The date and greeting depend on the viewer's clock, so they render after hydration.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  const cur = MODES.find((m) => m.id === mode) ?? MODES[0];
  const tpl = TEMPLATES.find((t) => t.id === template) ?? TEMPLATES[0];
  const router = useRouter();

  // Open the editor with this topic (or notes), length and template filled in.
  function writeStoryboard() {
    if (mode === 'brainstorm') return;
    const params = new URLSearchParams({
      mode: mode === 'notes' ? 'notes' : 'topic',
      length: String(length),
      template: DASHBOARD_TO_EDITOR_TEMPLATE[template],
    });
    // The text goes through sessionStorage: notes can be too long for a URL.
    try {
      const text = idea.trim();
      if (text) sessionStorage.setItem('az:handoff-topic', text);
      else sessionStorage.removeItem('az:handoff-topic');
    } catch {
      // Storage blocked: the editor just opens empty.
    }
    router.push(`/projects/new?${params.toString()}`);
  }
  // Real projects from the local database; the samples show until there are any.
  const [saved, setSaved] = useState<Card[] | null>(null);
  useEffect(() => {
    fetch('/api/projects', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ db: boolean; projects: SavedProject[] }>) : null))
      .then((d) => {
        if (d?.db && d.projects.length > 0) setSaved(d.projects.map(toCard));
      })
      .catch(() => {});
  }, []);
  const cards = saved ?? PROJECTS;
  const shown = cards.filter((p) => filter === 'all' || p.kind === filter);

  return (
    <DashboardShell active="home">
      <header className="top">
        <div className="col" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, color: '#6B6B66', minHeight: 18 }}>
            {now?.toLocaleDateString('en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </span>
          <h1 className="greet">{now ? greeting(now) : 'Welcome'}, Aman</h1>
        </div>
        <div className="top-tools">
          <label className="search">
            <Svg size={16}>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </Svg>
            <span className="sr-only">Search projects</span>
            <input type="search" placeholder="Search projects" />
          </label>
          <button type="button" aria-label="Help" className="icon-btn">
            <Svg stroke="#3F3F3B">
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01" />
            </Svg>
          </button>
        </div>
      </header>

      <section id="create" aria-labelledby="create-title" className="create">
        <div className="row-between fwrap">
          <h2
            id="create-title"
            style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.015em' }}
          >
            What do you want to explain today?
          </h2>
          <fieldset className="seg">
            <legend className="sr-only">Input mode</legend>
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={m.id === mode}
                className={m.id === mode ? 'on' : ''}
                onClick={() => setMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </fieldset>
        </div>
        <label htmlFor="idea" className="sr-only">
          Your topic or notes
        </label>
        <textarea
          id="idea"
          rows={3}
          placeholder={cur.ph}
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
        />
        <div className="row-between fwrap" style={{ gap: 16 }}>
          <div className="opts">
            <fieldset className="lengths">
              <legend className="sr-only">Length</legend>
              {[30, 60, 90].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={n === length}
                  className={n === length ? 'on' : ''}
                  onClick={() => setLength(n)}
                >
                  {n}s
                </button>
              ))}
            </fieldset>
            <button type="button" className="opt">
              <span className="dot" style={{ background: tpl.dot }} aria-hidden="true" />
              {tpl.name}
              <Chevron />
            </button>
            <button type="button" className="opt">
              <Svg size={16} stroke="#3F3F3B">
                <path d="M12 3v18M8 7v10M4 10v4M16 7v10M20 10v4" />
              </Svg>
              Voice: Brian
              <Chevron />
            </button>
            <button type="button" className="opt">
              Tone: Simple
              <Chevron />
            </button>
          </div>
          <button
            type="button"
            className="go"
            disabled={mode === 'brainstorm'}
            title={mode === 'brainstorm' ? 'Brainstorm is coming soon' : undefined}
            onClick={writeStoryboard}
          >
            <Svg size={16}>
              <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
              <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
            </Svg>
            {cur.cta}
          </button>
        </div>
        <div className="try">
          <span>Try:</span>
          {TRY.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setMode('topic');
                setIdea(t);
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </section>

      <section aria-label="How it works" className="steps">
        {STEPS.map(([title, desc], i) => (
          <div key={title} className="step">
            <span className="mono" style={{ fontSize: 12, color: 'var(--accent)', paddingTop: 2 }}>
              0{i + 1}
            </span>
            <div className="col" style={{ gap: 4 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
              <span style={{ fontSize: 13, color: '#6B6B66', lineHeight: 1.45 }}>{desc}</span>
            </div>
          </div>
        ))}
      </section>

      <section id="templates" aria-labelledby="tpl-title" className="col block">
        <div className="row-between" style={{ alignItems: 'baseline' }}>
          <div className="col" style={{ gap: 4 }}>
            <h2 id="tpl-title" className="h-sec">
              Templates
            </h2>
            <span className="sub">
              Pick a look. Every scene, caption and transition follows it.
            </span>
          </div>
        </div>
        <div className="tpls">
          {TEMPLATES.map((t) => {
            const on = t.id === template;
            return (
              <div key={t.id} className={on ? 'tpl on' : 'tpl'}>
                <div className="tpl-img">
                  <img src={t.img} alt={t.alt} loading="lazy" />
                  <span className="live">
                    <span aria-hidden="true" />
                    Live preview
                  </span>
                </div>
                <div className="row-between" style={{ padding: '4px 4px 2px' }}>
                  <div className="col" style={{ gap: 2 }}>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>{t.name}</span>
                    <span style={{ fontSize: 13, color: '#6B6B66' }}>{t.desc}</span>
                  </div>
                  <button
                    type="button"
                    aria-pressed={on}
                    className={on ? 'use on' : 'use'}
                    onClick={() => setTemplate(t.id)}
                  >
                    {on ? 'Selected' : 'Use'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section id="projects" aria-labelledby="proj-title" className="col block">
        <div className="row-between fwrap" style={{ alignItems: 'baseline' }}>
          <div className="col" style={{ gap: 4 }}>
            <h2 id="proj-title" className="h-sec">
              Recent videos
            </h2>
            <span className="sub">Drafts, renders and finished videos in one place.</span>
          </div>
          <fieldset className="filters">
            <legend className="sr-only">Filter</legend>
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={f.id === filter}
                className={f.id === filter ? 'on' : ''}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </fieldset>
        </div>
        <div className="projects">
          {shown.map((p) => (
            <div key={`${p.title}-${p.meta}`} className="proj">
              <div className="proj-img">
                <img
                  src={p.img}
                  alt=""
                  loading="lazy"
                  className={p.kind === 'draft' ? 'faded' : undefined}
                />
                <span className={`badge ${p.kind}`}>
                  <span aria-hidden="true" />
                  {p.status}
                </span>
                <span className="len mono">{p.length}</span>
                {p.kind === 'rendering' && (
                  <div className="progress">
                    <div className="row-between" style={{ fontSize: 12 }}>
                      <span style={{ fontWeight: 500 }}>{p.step}</span>
                      <span className="mono" style={{ color: '#3F3F3B' }}>
                        {p.pct}%
                      </span>
                    </div>
                    <div
                      className="bar"
                      aria-hidden="true"
                      style={{ height: 4, background: '#E9E6FF' }}
                    >
                      <div style={{ width: `${p.pct}%`, background: 'var(--accent)' }} />
                    </div>
                  </div>
                )}
              </div>
              <div className="col" style={{ gap: 2, padding: '0 2px' }}>
                <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>
                  {p.href ? <a href={p.href}>{p.title}</a> : p.title}
                </span>
                <span style={{ fontSize: 12, color: '#6B6B66' }}>{p.meta}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </DashboardShell>
  );
}
