import type { ReactNode } from 'react';
import { FAQ, ROADMAP, SHOWCASE, TEMPLATES, USE_CASES, WAVE } from '../lib/home-content';
import { SiteFooter, SiteHeader } from './site-nav';
import { WaitlistForm } from './waitlist-form';

// The homepage, built from the approved Claude Design homepage ("Ink & Violet" theme).
// The forms are not wired up yet: that comes with sign-in and the beta list.

const Icon = ({
  d,
  size = 16,
  stroke = 'currentColor',
  width = 2,
}: {
  d: ReactNode;
  size?: number;
  stroke?: string;
  width?: number;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={stroke}
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d}
  </svg>
);
const Check = () => (
  <Icon size={14} stroke="var(--accent-text)" width={2.4} d={<path d="m5 12 5 5 9-10" />} />
);
const Cross = () => (
  <Icon size={14} stroke="var(--muted)" width={2.2} d={<path d="M18 6 6 18M6 6l12 12" />} />
);

function Heading({
  eyebrow,
  title,
  id,
  children,
}: {
  eyebrow: string;
  title: string;
  id: string;
  children?: ReactNode;
}) {
  return (
    <div className="col" style={{ gap: 14, maxWidth: 720 }}>
      <span className="eyebrow">{eyebrow}</span>
      <h2 id={id} className="h2">
        {title}
      </h2>
      {children}
    </div>
  );
}

export default function Home() {
  return (
    <>
      <SiteHeader active="home" />

      <main>
        <section className="wrap row hero">
          <div className="col hero-copy">
            <span className="pill card">
              <span className="dot" aria-hidden="true" />
              Private beta · AI explainer videos
            </span>
            <h1 className="h1">Turn any idea into an explainer video.</h1>
            <p className="hero-sub">
              Type a topic or paste your notes. AutoZenly writes the script, voices it, animates
              every scene and syncs the captions. Ready to post in minutes.
            </p>
            <form className="row card topic-form" action="#cta">
              <label htmlFor="hero-topic" className="sr-only">
                Video topic
              </label>
              <input id="hero-topic" type="text" placeholder="How does compound interest work?" />
              <button type="submit" className="btn-accent">
                Generate video
                <Icon d={<path d="M5 12h14M13 6l6 6-6 6" />} />
              </button>
            </form>
            <div className="row ticks">
              <span>
                <Check />
                30 to 90 seconds
              </span>
              <span>
                <Check />
                Vertical 1080×1920 MP4
              </span>
              <span>
                <Check />
                No editing skills
              </span>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="glow" style={{ inset: '60px 40px' }} />
            <div
              className="az-float phone hero-phone-side"
              style={{ left: '2%', top: 80, rotate: '-7deg' }}
            >
              <img src="/home/photosynthesis.webp" alt="" />
            </div>
            <div className="phone hero-phone-main">
              <img src="/home/compound-interest.webp" alt="" />
            </div>
            <div
              className="az-float phone hero-phone-side"
              style={{ right: '2%', top: 110, rotate: '7deg' }}
            >
              <img src="/home/brain-sleep.webp" alt="" />
            </div>
            <div className="chip card" style={{ left: '6%', bottom: 40 }}>
              <span className="chip-icon">
                <Icon
                  size={15}
                  stroke="var(--accent-text)"
                  d={<path d="M12 3v18M8 7v10M4 10v4M16 7v10M20 10v4" />}
                />
              </span>
              <span>
                <strong style={{ fontWeight: 600 }}>Voiceover ready</strong>
                <br />
                <span className="muted">8 scenes · 0:58</span>
              </span>
            </div>
            <div className="chip card" style={{ right: '4%', bottom: 90 }}>
              <span className="chip-icon">
                <Icon
                  size={15}
                  stroke="var(--accent-text)"
                  d={
                    <>
                      <rect x="3" y="6" width="18" height="12" rx="2" />
                      <path d="M7 12h4M13 12h4" />
                    </>
                  }
                />
              </span>
              <span>
                <strong style={{ fontWeight: 600 }}>Captions synced</strong>
                <br />
                <span className="muted">Word by word</span>
              </span>
            </div>
          </div>
        </section>

        <section aria-labelledby="show-title" className="dark showcase">
          <div className="wrap row showcase-head">
            <div className="col" style={{ gap: 14, maxWidth: 640 }}>
              <span className="eyebrow" style={{ color: 'var(--accent-on-dark)' }}>
                Showcase
              </span>
              <h2 id="show-title" className="h2">
                Made for the feed. Built from a sentence.
              </h2>
            </div>
            <p className="lead" style={{ color: 'var(--dark-muted)' }}>
              Science, money, history, health, tech. Every video starts as one line of text and ends
              as a vertical explainer with voice, motion and captions.
            </p>
          </div>
          <div className="az-track marquee">
            {[
              ...SHOWCASE.map((m) => ({ ...m, copy: false })),
              ...SHOWCASE.map((m) => ({ ...m, copy: true })),
            ].map((m) => (
              <figure
                key={`${m.label}${m.copy ? '-loop' : ''}`}
                className="col"
                aria-hidden={m.copy || undefined}
              >
                <div className="dark-phone">
                  <img
                    src={m.img}
                    alt={`Explainer video: ${m.label}, ${m.tpl} template`}
                    loading="lazy"
                  />
                </div>
                <figcaption>
                  <span style={{ fontWeight: 500 }}>{m.label}</span>
                  <span style={{ color: 'var(--dark-muted)' }}>{m.tpl}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section
          id="how"
          aria-labelledby="how-title"
          className="wrap col section"
          style={{ paddingTop: 120 }}
        >
          <Heading eyebrow="How it works" title="From idea to video in four steps." id="how-title">
            <p className="muted" style={{ fontSize: 18, lineHeight: 1.55 }}>
              You stay in control of the story. AutoZenly does the production.
            </p>
          </Heading>
          <div
            className="grid"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))' }}
          >
            <div className="col card step">
              <div className="step-art" aria-hidden="true">
                <div
                  className="card"
                  style={{
                    display: 'flex',
                    gap: 4,
                    padding: 3,
                    borderRadius: 9,
                    alignSelf: 'flex-start',
                    fontSize: 11,
                  }}
                >
                  <span
                    style={{
                      padding: '4px 8px',
                      borderRadius: 6,
                      background: 'var(--ink)',
                      color: 'var(--bg)',
                    }}
                  >
                    Topic
                  </span>
                  <span className="muted" style={{ padding: '4px 8px' }}>
                    Notes
                  </span>
                  <span className="muted" style={{ padding: '4px 8px' }}>
                    Brainstorm
                  </span>
                </div>
                <div
                  className="card"
                  style={{ padding: 12, borderRadius: 10, fontSize: 13, lineHeight: 1.45 }}
                >
                  Why is the sky blue? Explain it simply for beginners.
                  <span
                    style={{
                      display: 'inline-block',
                      width: 1,
                      height: 14,
                      background: 'var(--accent-text)',
                      marginLeft: 2,
                      verticalAlign: 'middle',
                    }}
                  />
                </div>
                <div className="chipline">
                  <span>60s</span>
                  <span>Bold Dark</span>
                  <span>Voice: Brian</span>
                </div>
              </div>
              <div className="col step-body">
                <span className="mono" style={{ fontSize: 12, color: 'var(--accent-text)' }}>
                  01
                </span>
                <h3>Start with an idea</h3>
                <p>A topic, your own notes, or six ideas from AI when you're stuck.</p>
              </div>
            </div>

            <div className="col card step">
              <div className="step-art" aria-hidden="true" style={{ padding: 16, gap: 8 }}>
                {[
                  ['Hook: Why is the sky blue?', 'Title'],
                  ['Sunlight holds every color', 'Flow'],
                  ['Air scatters blue the most', 'Diagram'],
                  ['So the sky looks blue', 'Statement'],
                ].map(([text, tag], i) => (
                  <div
                    key={text}
                    className="scene card"
                    style={i === 1 ? { borderColor: 'var(--accent)' } : undefined}
                  >
                    <span className="mono muted">{i + 1}</span>
                    <span style={{ flexGrow: 1 }}>{text}</span>
                    <span className="tag">{tag}</span>
                  </div>
                ))}
              </div>
              <div className="col step-body">
                <span className="mono" style={{ fontSize: 12, color: 'var(--accent-text)' }}>
                  02
                </span>
                <h3>Shape the storyboard</h3>
                <p>See every scene's script and visual before anything renders. Edit freely.</p>
              </div>
            </div>

            <div className="col card step">
              <div
                className="step-art"
                aria-hidden="true"
                style={{
                  background: 'var(--dark)',
                  padding: 0,
                  alignItems: 'center',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: 196,
                    aspectRatio: '9 / 16',
                    borderRadius: 16,
                    padding: 4,
                    background: '#000',
                  }}
                >
                  <img
                    src="/home/sky-blue.webp"
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 12 }}
                  />
                </div>
              </div>
              <div className="col step-body">
                <span className="mono" style={{ fontSize: 12, color: 'var(--accent-text)' }}>
                  03
                </span>
                <h3>Generate</h3>
                <p>Voice, motion graphics, captions and music come together automatically.</p>
              </div>
            </div>

            <div className="col card step">
              <div className="step-art" aria-hidden="true">
                <div className="file card">
                  <span className="file-icon" style={{ background: 'var(--soft)' }}>
                    <Icon
                      size={18}
                      stroke="var(--accent-text)"
                      d={<path d="M12 4v11M7 10l5 5 5-5M5 20h14" />}
                    />
                  </span>
                  <span className="col">
                    <strong style={{ fontSize: 13, fontWeight: 600 }}>sky-is-blue-v1.mp4</strong>
                    <span className="muted">1080×1920 · 0:58 · 31 MB</span>
                  </span>
                </div>
                <div
                  className="file muted"
                  style={{ background: 'var(--surface)', border: '1px dashed var(--line)' }}
                >
                  <span className="file-icon" style={{ border: '1px solid var(--line)' }}>
                    <Icon
                      size={18}
                      width={1.8}
                      d={
                        <>
                          <rect x="3" y="3" width="18" height="18" rx="5" />
                          <circle cx="12" cy="12" r="4" />
                        </>
                      }
                    />
                  </span>
                  <span className="col">
                    <strong style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                      Post to Instagram
                    </strong>
                    <span>Coming soon</span>
                  </span>
                </div>
              </div>
              <div className="col step-body">
                <span className="mono" style={{ fontSize: 12, color: 'var(--accent-text)' }}>
                  04
                </span>
                <h3>Export and post</h3>
                <p>Download a ready-to-post MP4. Auto-posting to Instagram is next.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="features" aria-labelledby="feat-title" className="wrap col section">
          <Heading
            eyebrow="Features"
            title="Everything an explainer needs. Nothing you have to edit."
            id="feat-title"
          />
          <div
            className="grid"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}
          >
            <div className="row dark bento-wide">
              <div className="col" style={{ flex: '1 1 260px', gap: 12 }}>
                <h3
                  style={{
                    fontSize: 28,
                    lineHeight: 1.15,
                    fontWeight: 600,
                    letterSpacing: '-0.02em',
                  }}
                >
                  Motion graphics, not stock clips.
                </h3>
                <p style={{ fontSize: 16, lineHeight: 1.6, color: 'var(--dark-muted)' }}>
                  Diagrams, steps, timelines, charts and icons, animated in time with what's being
                  said. Clear and consistent, every time.
                </p>
              </div>
              <div
                aria-hidden="true"
                style={{ flex: '1 1 300px', display: 'flex', gap: 14, justifyContent: 'center' }}
              >
                {['pythagoras', 'vaccines', 'chatgpt'].map((f, i) => (
                  <div
                    key={f}
                    className="dark-phone"
                    style={{
                      width: 150,
                      borderRadius: 20,
                      padding: 5,
                      transform: i === 1 ? 'translateY(-24px)' : undefined,
                    }}
                  >
                    <img
                      src={`/home/${f}.webp`}
                      alt=""
                      loading="lazy"
                      style={{ borderRadius: 15 }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="card bento" style={{ minHeight: 380 }}>
              <div className="wave" aria-hidden="true">
                {WAVE.map((h, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed decorative bars
                  <span key={i} style={{ height: `${h}%` }} />
                ))}
              </div>
              <div className="col" style={{ gap: 10 }}>
                <h3>Natural AI voiceover</h3>
                <p>
                  Human-sounding narration from ElevenLabs. Pick a voice and pace; numbers and
                  acronyms are read correctly.
                </p>
              </div>
            </div>

            <div className="card bento">
              <div
                aria-hidden="true"
                className="col"
                style={{ alignItems: 'center', gap: 10, padding: '24px 0' }}
              >
                <span
                  style={{
                    padding: '10px 16px',
                    borderRadius: 12,
                    background: 'var(--ink)',
                    color: 'var(--bg)',
                    fontSize: 18,
                    fontWeight: 600,
                  }}
                >
                  blue light <span style={{ color: 'var(--accent-on-dark)' }}>scatters</span> most
                </span>
                <span className="mono muted" style={{ fontSize: 11 }}>
                  00:12.40 → 00:13.85
                </span>
              </div>
              <div className="col" style={{ gap: 10 }}>
                <h3>Captions synced to every word</h3>
                <p>
                  Word-level timing with the current word highlighted. Fix a spelling in one click.
                </p>
              </div>
            </div>

            <div className="card bento">
              <div aria-hidden="true" className="col" style={{ gap: 8, fontSize: 13 }}>
                <span
                  style={{
                    alignSelf: 'flex-end',
                    maxWidth: '80%',
                    padding: '10px 14px',
                    borderRadius: '16px 16px 4px 16px',
                    background: 'var(--ink)',
                    color: 'var(--bg)',
                  }}
                >
                  Make scene 3 shorter and use a diagram
                </span>
                <span
                  style={{
                    alignSelf: 'flex-start',
                    maxWidth: '80%',
                    padding: '10px 14px',
                    borderRadius: '16px 16px 16px 4px',
                    background: 'var(--soft)',
                  }}
                >
                  Done. Scene 3 is now a 3-step diagram, 4 seconds long.
                </span>
              </div>
              <div className="col" style={{ gap: 10 }}>
                <h3>Revise in plain words</h3>
                <p>
                  Ask for changes like you'd brief an editor. Only the changed scenes re-render.
                </p>
              </div>
            </div>

            <div className="card bento">
              <div aria-hidden="true" className="col" style={{ gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                  <span className="chip-icon" style={{ width: 34, height: 34, borderRadius: 10 }}>
                    <Icon
                      stroke="var(--accent-text)"
                      d={
                        <>
                          <path d="M9 18V5l12-2v13" />
                          <circle cx="6" cy="18" r="3" />
                          <circle cx="18" cy="16" r="3" />
                        </>
                      }
                    />
                  </span>
                  <span>Calm · Upbeat · Inspiring · Tech</span>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 999,
                    background: 'var(--bg)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: '35%',
                      height: '100%',
                      background: 'var(--accent)',
                      borderRadius: 999,
                    }}
                  />
                </div>
                <span className="muted" style={{ fontSize: 12 }}>
                  Music dips under the voice automatically
                </span>
              </div>
              <div className="col" style={{ gap: 10 }}>
                <h3>Music that knows its place</h3>
                <p>Background tracks by mood, mixed so the narration always comes first.</p>
              </div>
            </div>
          </div>
        </section>

        <section
          id="templates"
          aria-labelledby="tpl-title"
          className="wrap col section"
          style={{ gap: 48 }}
        >
          <div
            className="row"
            style={{ alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 }}
          >
            <Heading eyebrow="Templates" title="Three looks. One click to switch." id="tpl-title" />
            <p className="lead">
              Every scene, caption and transition follows the template, so a whole series looks like
              it belongs together.
            </p>
          </div>
          <div
            className="grid"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24 }}
          >
            {TEMPLATES.map((t) => (
              <figure key={t.name} className="col" style={{ gap: 16 }}>
                <div className="tpl-stage" style={{ background: t.bg }}>
                  <div className="phone">
                    <img src={t.img} alt={t.alt} loading="lazy" />
                  </div>
                </div>
                <figcaption className="col" style={{ gap: 4, padding: '0 6px' }}>
                  <span style={{ fontSize: 18, fontWeight: 600 }}>{t.name}</span>
                  <span className="muted" style={{ fontSize: 15 }}>
                    {t.desc}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section aria-labelledby="use-title" className="wrap col section" style={{ gap: 48 }}>
          <Heading eyebrow="Who it's for" title="For anyone who explains things." id="use-title" />
          <div
            className="grid"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}
          >
            {USE_CASES.map((u) => (
              <article key={u.title} className="col card use">
                <img src={u.img} alt={u.alt} loading="lazy" />
                <div className="col">
                  <h3 style={{ fontSize: 22, fontWeight: 600 }}>{u.title}</h3>
                  <p className="muted" style={{ fontSize: 15, lineHeight: 1.6 }}>
                    {u.desc}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section
          id="compare"
          aria-labelledby="compare-title"
          className="wrap col section"
          style={{ gap: 48 }}
        >
          <div
            className="row"
            style={{ alignItems: 'flex-end', justifyContent: 'space-between', gap: 24 }}
          >
            <Heading
              eyebrow="Why AutoZenly"
              title="Hours of editing vs. one prompt."
              id="compare-title"
            />
            <p className="lead">
              Built for creators and teams who want clean, consistent explainers every day without
              living in a timeline editor.
            </p>
          </div>
          <div className="compare-grid">
            <article className="card compare-card">
              <div
                className="row"
                style={{ justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
                  MANUAL WORKFLOW
                </span>
                <span className="badge">4–6 hours / video</span>
              </div>
              <h3>Traditional editing</h3>
              <ul className="compare-list">
                <li>
                  <Cross />
                  <span>Write script, record takes, clean audio, and time captions by hand</span>
                </li>
                <li>
                  <Cross />
                  <span>Keyframe charts, callouts, and transitions from scratch each post</span>
                </li>
                <li>
                  <Cross />
                  <span>$50–$150+ per outsourced freelance short with slow revisions</span>
                </li>
                <li>
                  <Cross />
                  <span>Fonts, margins, and pacing drift across every upload</span>
                </li>
              </ul>
            </article>

            <article className="card compare-card pro">
              <div
                className="row"
                style={{ justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span className="mono" style={{ fontSize: 12, color: 'var(--accent-text)' }}>
                  WITH AUTOZENLY
                </span>
                <span className="badge now">~2 minutes</span>
              </div>
              <h3>Automated explainer engine</h3>
              <ul className="compare-list">
                <li>
                  <Check />
                  <span>Topic or notes turn into a structured 5–12 scene storyboard</span>
                </li>
                <li>
                  <Check />
                  <span>
                    12 animated motion-graphics layouts + word-synced captions &amp; music
                  </span>
                </li>
                <li>
                  <Check />
                  <span>Edit any line or ask for patch revisions in plain English</span>
                </li>
                <li>
                  <Check />
                  <span>Consistent 1080×1920 MP4 exports locked to your chosen template</span>
                </li>
              </ul>
            </article>
          </div>
        </section>

        <section id="roadmap" aria-labelledby="road-title" className="wrap row section">
          <div className="col" style={{ flex: '1 1 340px', gap: 14 }}>
            <span className="eyebrow">Roadmap</span>
            <h2 id="road-title" className="h2">
              Where AutoZenly is going.
            </h2>
            <p className="muted" style={{ fontSize: 17, lineHeight: 1.6 }}>
              We're starting with the hardest part: videos worth posting. Then we take care of
              everything after.
            </p>
          </div>
          <ol
            className="col road"
            style={{ flex: '1 1 520px', padding: 0, listStyle: 'none', gap: 12 }}
          >
            {ROADMAP.map((r, i) => (
              <li key={r.when} className="card">
                <span className={i === 0 ? 'badge now' : 'badge'}>{r.when}</span>
                <div className="col" style={{ gap: 4 }}>
                  <span style={{ fontSize: 17, fontWeight: 600 }}>{r.title}</span>
                  <span className="muted" style={{ fontSize: 15, lineHeight: 1.55 }}>
                    {r.desc}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="faq"
          aria-labelledby="faq-title"
          className="col section"
          style={{ maxWidth: 860, margin: '0 auto', paddingInline: 'var(--pad)', gap: 32 }}
        >
          <h2
            id="faq-title"
            style={{
              fontSize: 'clamp(30px, 3.5vw, 44px)',
              fontWeight: 600,
              letterSpacing: '-0.03em',
              textAlign: 'center',
            }}
          >
            Questions
          </h2>
          <div className="col" style={{ gap: 10 }}>
            {FAQ.map((f) => (
              <details key={f.q} className="card">
                <summary>
                  {f.q}
                  <span className="plus" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p className="muted" style={{ paddingBottom: 22, fontSize: 15, lineHeight: 1.65 }}>
                  {f.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="partner-title" className="wrap" style={{ paddingTop: 72 }}>
          <div className="card row partner-banner">
            <div className="col" style={{ gap: 12, flex: '1 1 420px' }}>
              <span className="eyebrow">Partner program</span>
              <h2
                id="partner-title"
                style={{
                  fontSize: 'clamp(26px, 3vw, 36px)',
                  lineHeight: 1.1,
                  fontWeight: 600,
                  letterSpacing: '-0.025em',
                }}
              >
                Share AutoZenly and earn a planned 25% recurring commission.
              </h2>
              <p className="muted" style={{ fontSize: 15, lineHeight: 1.6, maxWidth: 520 }}>
                Recommend AutoZenly in your tutorials, Reels, or newsletter. Join the partner
                waitlist for ready-to-share demo clips. Final terms come before launch.
              </p>
              <div className="row partner-stats">
                <span className="badge now">Coming soon</span>
                <span className="badge">Planned 25%</span>
                <span className="badge">Illustrative terms</span>
              </div>
            </div>
            <div className="row" style={{ gap: 10, alignItems: 'center' }}>
              <a href="/affiliates#calculator" className="btn-outline">
                Calculate earnings
              </a>
              <a href="/affiliates" className="btn-dark" style={{ height: 48, padding: '0 20px' }}>
                Explore affiliate program →
              </a>
            </div>
          </div>
        </section>

        <section id="cta" style={{ padding: '72px var(--pad) 40px' }}>
          <div className="row dark cta">
            <div
              className="glow"
              aria-hidden="true"
              style={{ right: -120, top: -120, width: 420, height: 420, filter: 'blur(70px)' }}
            />
            <div className="col" style={{ position: 'relative', flex: '1 1 420px', gap: 22 }}>
              <h2
                style={{
                  fontSize: 'clamp(34px, 4.5vw, 58px)',
                  lineHeight: 1.04,
                  fontWeight: 600,
                  letterSpacing: '-0.035em',
                }}
              >
                Your next explainer is one sentence away.
              </h2>
              <p
                style={{ maxWidth: 460, fontSize: 17, lineHeight: 1.6, color: 'var(--dark-muted)' }}
              >
                AutoZenly is in private beta. Join the list and we'll send your invite as soon as a
                spot opens.
              </p>
              <WaitlistForm />
            </div>
            <div
              aria-hidden="true"
              style={{
                position: 'relative',
                flex: '1 1 320px',
                display: 'flex',
                gap: 14,
                justifyContent: 'center',
              }}
            >
              {['french-revolution', 'sleep-better', 'supply-demand'].map((f, i) => (
                <div
                  key={f}
                  className="dark-phone"
                  style={{
                    width: 140,
                    borderRadius: 20,
                    padding: 5,
                    border: 0,
                    transform: i === 1 ? undefined : 'translateY(20px)',
                  }}
                >
                  <img src={`/home/${f}.webp`} alt="" loading="lazy" style={{ borderRadius: 15 }} />
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
