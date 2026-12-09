'use client';

import { useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, type EditorSettings } from '../../../lib/editor-content';
import { loadPreferences, savePreferences } from '../../../lib/preferences';
import { DashboardShell } from '../shell';

const TEMPLATE_DETAILS: {
  id: EditorSettings['templateId'];
  name: string;
  desc: string;
  bestFor: string;
  font: string;
  img: string;
  alt: string;
  swatches: string[];
}[] = [
  {
    id: 'clean-light',
    name: 'Clean Light',
    desc: 'Calm, minimal, edtech',
    bestFor: 'Explainers, tutorials, finance basics, and science',
    font: 'Inter + Space Grotesk',
    img: '/home/compound-interest.webp',
    alt: 'Clean Light template preview',
    swatches: ['#FAF9F5', '#111111', '#2F6FEB', '#E6E4DD'],
  },
  {
    id: 'bold-dark',
    name: 'Bold Dark',
    desc: 'Punchy facts and finance',
    bestFor: 'High-contrast hooks, stats, myths, and tech news',
    font: 'Space Grotesk + Inter',
    img: '/home/brain-sleep.webp',
    alt: 'Bold Dark template preview',
    swatches: ['#0E0E11', '#FFFFFF', '#B5F23D', '#27272E'],
  },
  {
    id: 'chalkboard',
    name: 'Chalkboard',
    desc: 'Friendly teacher style',
    bestFor: 'Classroom topics, biology, history, and step-by-step lessons',
    font: 'Caveat + Kalam',
    img: '/home/photosynthesis.webp',
    alt: 'Chalkboard template preview',
    swatches: ['#1F3B2D', '#F7F5EE', '#F2C94C', '#315442'],
  },
  {
    id: 'flat-cartoon',
    name: 'Flat Cartoon',
    desc: 'Bright drawings for lessons and money basics',
    bestFor: 'School lessons, nature and science basics, saving and budgeting',
    font: 'Inter (heavy) + Space Grotesk',
    img: '/home/flat-cartoon.webp',
    alt: 'Flat Cartoon template preview',
    swatches: ['#FFF6E5', '#1E2A3A', '#C2410C', '#FFC53D'],
  },
  {
    id: 'documentary',
    name: 'Documentary',
    desc: 'Real photos on paper for history, places and money stories',
    bestFor: 'History, news, famous people, places, real-world money stories',
    font: 'Serif + typewriter',
    img: '/home/documentary.webp',
    alt: 'Documentary template preview',
    swatches: ['#F2EBDD', '#221E1A', '#B23A2E', '#F2C14E'],
  },
];

export function TemplatesScreen() {
  const [defaultTpl, setDefaultTpl] = useState<EditorSettings['templateId']>(
    DEFAULT_SETTINGS.templateId,
  );

  useEffect(() => {
    setDefaultTpl(loadPreferences().templateId);
  }, []);

  function pickDefault(id: EditorSettings['templateId']) {
    const saved = savePreferences({ templateId: id });
    setDefaultTpl(saved.templateId);
  }

  return (
    <DashboardShell active="templates">
      <header className="top">
        <div className="col" style={{ gap: 4 }}>
          <span className="mono" style={{ fontSize: 12, color: 'var(--accent)' }}>
            TEMPLATES
          </span>
          <h1 className="greet">Video templates</h1>
          <span className="sub">
            Pick a default look for new videos. Every scene, caption, and transition follows it.
          </span>
        </div>
      </header>

      <section className="tpls" aria-label="Available templates">
        {TEMPLATE_DETAILS.map((t) => {
          const isDefault = t.id === defaultTpl;
          return (
            <article key={t.id} className={isDefault ? 'tpl on' : 'tpl'}>
              <div className="tpl-img">
                {/* biome-ignore lint/performance/noImgElement: animated webp preview matches dashboard cards */}
                <img src={t.img} alt={t.alt} loading="lazy" />
                <span className="live">
                  <span aria-hidden="true" />
                  9:16 preview
                </span>
              </div>
              <div className="col" style={{ gap: 10, padding: '4px 4px 2px' }}>
                <div className="row-between">
                  <div className="col" style={{ gap: 2 }}>
                    <h2 style={{ fontSize: 16, fontWeight: 600 }}>{t.name}</h2>
                    <span style={{ fontSize: 13, color: '#6B6B66' }}>{t.desc}</span>
                  </div>
                  <div className="swatches" aria-hidden="true">
                    {t.swatches.map((hex) => (
                      <span key={hex} className="swatch" style={{ background: hex }} title={hex} />
                    ))}
                  </div>
                </div>
                <p style={{ fontSize: 13, color: '#3F3F3B', lineHeight: 1.45 }}>
                  <strong>Best for:</strong> {t.bestFor}
                </p>
                <p className="mono" style={{ fontSize: 12, color: '#6B6B66' }}>
                  Fonts: {t.font}
                </p>
                <div className="row-between" style={{ gap: 8, paddingTop: 4 }}>
                  <button
                    type="button"
                    aria-pressed={isDefault}
                    className={isDefault ? 'use on' : 'use'}
                    onClick={() => pickDefault(t.id)}
                  >
                    {isDefault ? 'Default' : 'Set as default'}
                  </button>
                  <a href={`/projects/new?template=${t.id}`} className="screen-link-btn">
                    Use in new video →
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </DashboardShell>
  );
}
