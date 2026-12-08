import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '../site-nav';
import { WaitlistForm } from '../waitlist-form';
import { AffiliatesCalculator } from './affiliates-calculator';

export const metadata: Metadata = {
  title: 'Affiliate Partner Program · AutoZenly',
  description:
    'Join the AutoZenly partner waitlist. Planned: 25% recurring commission for sharing AutoZenly — the AI explainer video generator for Reels, Shorts, and TikTok.',
};

const PERKS = [
  {
    eyebrow: 'PLANNED 25%',
    title: 'True recurring revenue',
    desc: 'The planned rate is 25% on every subscription renewal, monthly or annual, for as long as your referred creator stays subscribed.',
  },
  {
    eyebrow: '60-DAY COOKIE',
    title: 'Generous attribution window',
    desc: 'When someone watches your tutorial and signs up weeks later, your referral link or creator code still credits you.',
  },
  {
    eyebrow: 'PROMO KIT',
    title: 'Ready-to-post vertical assets',
    desc: 'Get sample 9:16 explainer clips, before/after comparisons, and product screenshots so you can publish in minutes.',
  },
] as const;

const PARTNER_STEPS = [
  {
    n: '01',
    title: 'Apply in 30 seconds',
    desc: 'Join our private-beta partner list below. Approved partners get early product access and their unique tracking link before public launch.',
  },
  {
    n: '02',
    title: 'Share real demos & tutorials',
    desc: 'Show how AutoZenly turns notes or topics into finished Reels and Shorts on YouTube, Instagram, TikTok, newsletters, or blogs.',
  },
  {
    n: '03',
    title: 'Get paid every month',
    desc: 'Track clicks, signups, and recurring commissions in real time. Planned: payouts settle monthly above a $50 threshold.',
  },
] as const;

const AUDIENCES = [
  {
    title: 'YouTube & AI tool reviewers',
    img: '/home/use-creators.webp',
    alt: 'Creator desk with monitor showing vertical explainer videos',
    desc: 'Walk viewers through prompt-to-video workflows and earn recurring payouts from every creator who tries AutoZenly.',
  },
  {
    title: 'Educators & course builders',
    img: '/home/use-educators.webp',
    alt: 'Teacher desk with lesson notes and explainer video on phone',
    desc: 'Recommend AutoZenly to teachers, tutors, and cohort students turning lesson notes into short explainers.',
  },
  {
    title: 'Agencies & newsletters',
    img: '/home/use-brands.webp',
    alt: 'Laptop showing a three-step explainer workflow',
    desc: 'Bundle AutoZenly into client social workflows or feature it in creator-economy and AI newsletters.',
  },
] as const;

const RULES = [
  {
    q: 'How much commission do partners earn?',
    a: 'Planned terms: partners earn 25% recurring commission on net subscription revenue for every paying customer referred through their link or personal creator code.',
  },
  {
    q: 'How long does the referral cookie last?',
    a: 'Planned: 60 days from the visitor’s click. If they create an account within 60 days and upgrade to a paid plan, the conversion is attributed to you.',
  },
  {
    q: 'When and how are payouts sent?',
    a: 'Planned: commissions clear after a 30-day refund hold and pay out monthly once your approved balance reaches $50 USD (via Wise, PayPal, or bank transfer).',
  },
  {
    q: 'Are there promotion rules?',
    a: 'Yes: share authentic reviews, tutorials, Reels, or newsletters. Paid search ads bidding on "AutoZenly" brand keywords and generic coupon-farm sites are not eligible.',
  },
  {
    q: 'Can I join during the private beta?',
    a: 'Yes. Early beta partners get priority onboarding, free test video credits to film demos, and first access to the planned 25% recurring tier at launch.',
  },
] as const;

const SPARK_BARS = [
  { id: 'm1', h: 28 },
  { id: 'm2', h: 42 },
  { id: 'm3', h: 38 },
  { id: 'm4', h: 56 },
  { id: 'm5', h: 68 },
  { id: 'm6', h: 82 },
  { id: 'm7', h: 100 },
] as const;

export default function AffiliatesPage() {
  return (
    <>
      <SiteHeader active="affiliates" />

      <main>
        <section className="wrap row hero aff-hero">
          <div className="col hero-copy">
            <span className="pill card">
              <span className="dot" aria-hidden="true" />
              Partner program · coming soon
            </span>
            <h1 className="h1">Share AutoZenly. Earn recurring commission.</h1>
            <p className="hero-sub">
              Introduce creators, educators, and teams to the AI explainer video engine. The planned
              terms are 25% recurring commission on every renewal, with a 60-day cookie window.
            </p>
            <div className="row" style={{ gap: 12, alignItems: 'center' }}>
              <a href="#apply" className="btn-accent" style={{ height: 50, padding: '0 24px' }}>
                Apply as a partner →
              </a>
              <a href="#calculator" className="btn-outline">
                Estimate earnings
              </a>
            </div>
            <div className="row ticks">
              <span>Planned: 25% recurring</span>
              <span>·</span>
              <span>60-day attribution</span>
              <span>·</span>
              <span>$50 min payout</span>
            </div>
          </div>

          <div className="aff-stage" aria-hidden="true">
            <div className="glow" style={{ inset: '40px 30px' }} />

            <div className="aff-stage-phones">
              <div className="phone aff-phone-back">
                {/* biome-ignore lint/performance/noImgElement: animated webp preview */}
                <img src="/home/brain-sleep.webp" alt="" />
              </div>
              <div className="phone aff-phone-front">
                {/* biome-ignore lint/performance/noImgElement: animated webp preview */}
                <img src="/home/compound-interest.webp" alt="" />
              </div>
            </div>

            <div className="card aff-float-card aff-card-top">
              <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                PARTNER LINK
              </span>
              <span className="mono" style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>
                autozenlyai.com/?ref=creator
              </span>
            </div>

            <div className="card aff-float-card aff-card-bottom">
              <div
                className="row"
                style={{ justifyContent: 'space-between', alignItems: 'center', gap: 16 }}
              >
                <div className="col" style={{ gap: 2 }}>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                    EXAMPLE PAYOUT
                  </span>
                  <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>
                    $1,170
                    <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 400 }}>
                      /mo
                    </span>
                  </span>
                </div>
                <span className="aff-pill-green">+25% recurring</span>
              </div>
              <div className="aff-spark" aria-hidden="true">
                {SPARK_BARS.map((bar) => (
                  <span key={bar.id} style={{ height: `${bar.h}%` }} />
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="wrap col section" style={{ paddingTop: 32 }}>
          <div
            className="grid"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}
          >
            {PERKS.map((p) => (
              <article key={p.title} className="card bento aff-perk">
                <span className="eyebrow">{p.eyebrow}</span>
                <div className="col" style={{ gap: 10 }}>
                  <h3>{p.title}</h3>
                  <p>{p.desc}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="calculator" className="wrap col section">
          <div className="col" style={{ gap: 14, maxWidth: 720 }}>
            <span className="eyebrow">Earnings calculator</span>
            <h2 className="h2">See how recurring referrals compound.</h2>
          </div>
          <div className="dark aff-calc-box">
            <div
              className="glow"
              aria-hidden="true"
              style={{ right: -100, top: -120, width: 380, height: 380, filter: 'blur(70px)' }}
            />
            <AffiliatesCalculator />
          </div>
        </section>

        <section className="wrap col section">
          <div className="col" style={{ gap: 14, maxWidth: 720 }}>
            <span className="eyebrow">How it works</span>
            <h2 className="h2">Three steps from link to monthly payout.</h2>
          </div>
          <div
            className="grid"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}
          >
            {PARTNER_STEPS.map((s) => (
              <article key={s.n} className="card step" style={{ minHeight: 230 }}>
                <span className="eyebrow">STEP {s.n}</span>
                <div className="col" style={{ gap: 10 }}>
                  <h3>{s.title}</h3>
                  <p>{s.desc}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="wrap col section">
          <div className="col" style={{ gap: 14, maxWidth: 720 }}>
            <span className="eyebrow">Who it is for</span>
            <h2 className="h2">Built for creators who teach, review, or advise.</h2>
          </div>
          <div
            className="grid"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}
          >
            {AUDIENCES.map((a) => (
              <article key={a.title} className="col card use">
                {/* biome-ignore lint/performance/noImgElement: matches homepage use-case cards */}
                <img src={a.img} alt={a.alt} loading="lazy" />
                <div className="col">
                  <h3 style={{ fontSize: 22, fontWeight: 600 }}>{a.title}</h3>
                  <p style={{ fontSize: 15, lineHeight: 1.6, color: 'var(--muted)' }}>{a.desc}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="wrap col section" style={{ maxWidth: 860 }}>
          <div className="col" style={{ gap: 14 }}>
            <span className="eyebrow">Program FAQ</span>
            <h2 className="h2">Clear terms, no fine-print traps.</h2>
          </div>
          <div className="col" style={{ gap: 12 }}>
            {RULES.map((item) => (
              <details key={item.q} className="card">
                <summary>
                  <span>{item.q}</span>
                  <span className="plus" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p
                  style={{
                    paddingBottom: 22,
                    fontSize: 15,
                    lineHeight: 1.65,
                    color: 'var(--muted)',
                  }}
                >
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        <section id="apply" style={{ padding: '72px var(--pad) 40px' }}>
          <div className="row dark cta">
            <div
              className="glow"
              aria-hidden="true"
              style={{ right: -120, top: -120, width: 420, height: 420, filter: 'blur(70px)' }}
            />
            <div className="col" style={{ position: 'relative', flex: '1 1 440px', gap: 20 }}>
              <span className="eyebrow" style={{ color: 'var(--accent-on-dark)' }}>
                Early partner cohort
              </span>
              <h2
                style={{
                  fontSize: 'clamp(32px, 4.2vw, 52px)',
                  lineHeight: 1.05,
                  fontWeight: 600,
                  letterSpacing: '-0.035em',
                }}
              >
                Ready to become an AutoZenly partner?
              </h2>
              <p
                style={{ maxWidth: 480, fontSize: 17, lineHeight: 1.6, color: 'var(--dark-muted)' }}
              >
                Enter your email to request partner access. We onboard beta partners in weekly
                batches with early demo credits and your unique referral link.
              </p>
              <WaitlistForm
                source="affiliates"
                inputId="affiliate-email"
                buttonLabel="Apply as partner"
                placeholder="creator@yourchannel.com"
                successMessage="Partner application received! We'll email your referral link and demo kit when the next batch opens."
                alreadyMessage="You're already on our partner list — we'll reach out with your invite soon."
              />
            </div>
            <div
              className="col"
              style={{
                position: 'relative',
                flex: '0 1 320px',
                gap: 12,
                padding: 24,
                borderRadius: 24,
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid var(--dark-line)',
              }}
            >
              <span className="mono" style={{ fontSize: 12, color: 'var(--accent-on-dark)' }}>
                PARTNER SUMMARY
              </span>
              <div className="aff-summary-row">
                <span>Commission</span>
                <strong>25% recurring (planned)</strong>
              </div>
              <div className="aff-summary-row">
                <span>Cookie duration</span>
                <strong>60 days (planned)</strong>
              </div>
              <div className="aff-summary-row">
                <span>Payout threshold</span>
                <strong>$50 USD / monthly (planned)</strong>
              </div>
              <div className="aff-summary-row">
                <span>Beta perk</span>
                <strong>Free demo credits</strong>
              </div>
            </div>
          </div>
        </section>
        <p className="wrap muted aff-disclaimer">
          The partner program isn’t live yet. The rate, cookie window, payout threshold and timing
          shown here are planned and may change; final terms will be published before launch.
          Earnings figures are illustrative examples, not a promise of income.
        </p>
      </main>

      <SiteFooter />
    </>
  );
}
