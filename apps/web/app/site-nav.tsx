'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { FOOTER_COLUMNS, NAV_ITEMS } from '../lib/site-links';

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

/** True when `href` is the current page or a section of it (e.g. /use-cases/teachers). */
function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader({ active }: { active?: 'home' | 'affiliates' }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname() ?? '/';
  const onAffiliates = active === 'affiliates' || isActive(pathname, '/affiliates');

  return (
    <header className="site-header">
      <div className="wrap row nav">
        <a href="/" className="logo">
          <BrandLogo />
          <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' }}>AutoZenly</span>
        </a>

        <nav aria-label="Primary" className="row nav-links">
          {NAV_ITEMS.map((item) => {
            const isCurrent = isActive(pathname, item.href);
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
          <a href="/signin" className="btn-plain">
            Sign in
          </a>
          <a href={onAffiliates ? '#apply' : '/#cta'} className="btn-dark">
            {onAffiliates ? 'Become a partner' : 'Join the beta'}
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
            const isCurrent = isActive(pathname, item.href);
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
            <a href="/signin" className="btn-plain" onClick={() => setMenuOpen(false)}>
              Sign in
            </a>
            <a
              href={onAffiliates ? '#apply' : '/#cta'}
              className="btn-dark"
              onClick={() => setMenuOpen(false)}
            >
              {onAffiliates ? 'Become a partner' : 'Join the beta'}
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

        {FOOTER_COLUMNS.map((col) => (
          <nav key={col.heading} aria-label={col.heading} className="col footer-col">
            <span className="footer-heading">{col.heading}</span>
            {col.links.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
        ))}
      </div>

      <div className="row footer-bottom">
        <span>© 2026 AutoZenly · Private beta</span>
        <span>Built for educators, knowledge creators &amp; teams</span>
      </div>
    </footer>
  );
}
