'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';

function NavIcon({
  d,
  size = 16,
  stroke = 'currentColor',
  width = 2,
}: {
  d: ReactNode;
  size?: number;
  stroke?: string;
  width?: number;
}) {
  return (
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
}

export function BrandLogo({ small = false }: { small?: boolean }) {
  const s = small ? 24 : 30;
  return (
    <span
      className="logo-mark"
      aria-hidden="true"
      style={{ width: s, height: s, borderRadius: small ? 7 : 9 }}
    >
      <NavIcon
        size={small ? 13 : 16}
        stroke="var(--bg)"
        width={small ? 2.4 : 2.2}
        d={<path d="M5 5h14L5 19h14" />}
      />
    </span>
  );
}

const NAV_ITEMS = [
  { href: '/#how', label: 'How it works' },
  { href: '/#features', label: 'Features' },
  { href: '/#templates', label: 'Templates' },
  { href: '/affiliates', label: 'Affiliates', badge: '25%' },
  { href: '/#roadmap', label: 'Roadmap' },
  { href: '/#faq', label: 'FAQ' },
] as const;

export function SiteHeader({ active = 'home' }: { active?: 'home' | 'affiliates' }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="wrap row nav">
        <a href="/" className="logo">
          <BrandLogo />
          <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' }}>AutoZenly</span>
        </a>

        <nav aria-label="Primary" className="row nav-links">
          {NAV_ITEMS.map((item) => {
            const isCurrent = item.href === '/affiliates' && active === 'affiliates';
            return (
              <a
                key={item.href}
                href={item.href}
                aria-current={isCurrent ? 'page' : undefined}
                className={isCurrent ? 'nav-link on' : 'nav-link'}
              >
                <span>{item.label}</span>
                {'badge' in item && <span className="nav-badge">{item.badge}</span>}
              </a>
            );
          })}
        </nav>

        <div className="row nav-actions">
          <a href="/dashboard" className="btn-plain">
            Sign in
          </a>
          <a href={active === 'affiliates' ? '#apply' : '/#cta'} className="btn-dark">
            {active === 'affiliates' ? 'Become a partner' : 'Join the beta'}
          </a>
          <button
            type="button"
            className="nav-menu-btn"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <NavIcon
              size={20}
              d={
                menuOpen ? (
                  <path d="M18 6 6 18M6 6l12 12" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )
              }
            />
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav aria-label="Mobile" className="wrap mobile-drawer">
          {NAV_ITEMS.map((item) => {
            const isCurrent = item.href === '/affiliates' && active === 'affiliates';
            return (
              <a
                key={item.href}
                href={item.href}
                aria-current={isCurrent ? 'page' : undefined}
                className={isCurrent ? 'mobile-link on' : 'mobile-link'}
                onClick={() => setMenuOpen(false)}
              >
                <span>{item.label}</span>
                {'badge' in item && <span className="nav-badge">{item.badge}</span>}
              </a>
            );
          })}
          <div className="row mobile-actions">
            <a href="/dashboard" className="btn-plain" onClick={() => setMenuOpen(false)}>
              Sign in
            </a>
            <a
              href={active === 'affiliates' ? '#apply' : '/#cta'}
              className="btn-dark"
              onClick={() => setMenuOpen(false)}
            >
              {active === 'affiliates' ? 'Become a partner' : 'Join the beta'}
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="wrap site-footer">
      <div className="footer-grid">
        <div className="col" style={{ gap: 12, maxWidth: 300 }}>
          <a href="/" className="logo" style={{ color: 'var(--ink)', fontWeight: 600 }}>
            <BrandLogo small />
            AutoZenly
          </a>
          <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--muted)' }}>
            Turn any topic or notes into a 9:16 motion-graphics explainer video with synced voice,
            captions, and music.
          </p>
        </div>

        <nav aria-label="Product" className="col footer-col">
          <span className="footer-heading">Product</span>
          <a href="/#how">How it works</a>
          <a href="/#features">Features</a>
          <a href="/#templates">Templates</a>
          <a href="/#compare">Why AutoZenly</a>
        </nav>

        <nav aria-label="Partners" className="col footer-col">
          <span className="footer-heading">Partners</span>
          <a href="/affiliates">Affiliate program (25%)</a>
          <a href="/affiliates#calculator">Earnings calculator</a>
          <a href="/affiliates#apply">Apply as partner</a>
          <a href="/#roadmap">Roadmap</a>
        </nav>

        <nav aria-label="Access" className="col footer-col">
          <span className="footer-heading">Access</span>
          <a href="/#cta">Join private beta</a>
          <a href="/dashboard">Dashboard</a>
          <a href="/#faq">FAQ</a>
        </nav>
      </div>

      <div className="row footer-bottom">
        <span>© 2026 AutoZenly · Private beta</span>
        <span>Built for educators, knowledge creators &amp; teams</span>
      </div>
    </footer>
  );
}
