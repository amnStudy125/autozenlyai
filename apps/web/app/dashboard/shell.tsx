'use client';

import type { ReactNode } from 'react';
import { signOutAction } from './actions';
import './dashboard.css';

export function Svg({
  children,
  size = 18,
  width = 1.8,
  stroke = 'currentColor',
}: {
  children: ReactNode;
  size?: number;
  width?: number;
  stroke?: string;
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
      {children}
    </svg>
  );
}

export type NavSection = 'home' | 'templates' | 'voices' | 'settings';

export function DashboardShell({ active, children }: { active: NavSection; children: ReactNode }) {
  return (
    <div className="dash">
      <nav aria-label="Main" className="side">
        <a href="/dashboard" className="side-logo">
          <span className="logo-mark" aria-hidden="true">
            <Svg size={16} width={2.2} stroke="#FFFFFF">
              <path d="M5 5h14L5 19h14" />
            </Svg>
          </span>
          <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' }}>AutoZenly</span>
        </a>
        <a href="/projects/new" className="new-video">
          <Svg size={16} width={2}>
            <path d="M12 5v14M5 12h14" />
          </Svg>
          New video
        </a>
        <div className="side-group">
          <a
            href="/dashboard"
            aria-current={active === 'home' ? 'page' : undefined}
            className="side-link"
          >
            <Svg>
              <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
            </Svg>
            Home
          </a>
          <a href="/dashboard#projects" className="side-link">
            <Svg>
              <rect x="3" y="3" width="7" height="9" rx="1.5" />
              <rect x="14" y="3" width="7" height="5" rx="1.5" />
              <rect x="14" y="12" width="7" height="9" rx="1.5" />
              <rect x="3" y="16" width="7" height="5" rx="1.5" />
            </Svg>
            Projects
          </a>
          <a
            href="/dashboard/templates"
            aria-current={active === 'templates' ? 'page' : undefined}
            className="side-link"
          >
            <Svg>
              <rect x="6" y="2" width="12" height="20" rx="2.5" />
              <path d="M9 7h6M9 11h6M9 15h3" />
            </Svg>
            Templates
          </a>
          <a
            href="/dashboard/voices"
            aria-current={active === 'voices' ? 'page' : undefined}
            className="side-link"
          >
            <Svg>
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </Svg>
            Voices &amp; music
          </a>
          <a
            href="/dashboard/settings"
            aria-current={active === 'settings' ? 'page' : undefined}
            className="side-link"
          >
            <Svg>
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </Svg>
            Settings
          </a>
        </div>
        <div className="side-group">
          <span className="mono side-label">Coming later</span>
          {['Publishing', 'Brand kit'].map((label) => (
            <div key={label} className="side-soon">
              <span>{label}</span>
              <span className="soon">Soon</span>
            </div>
          ))}
        </div>
        <div className="side-fill" />
        <div className="usage">
          <div className="row-between">
            <span style={{ fontSize: 13, fontWeight: 600 }}>This month</span>
            <span className="mono" style={{ fontSize: 11, color: '#6B6B66' }}>
              Offline
            </span>
          </div>
          <div style={{ fontSize: 13, color: '#3F3F3B' }}>Local pipeline · 0 credits</div>
          <div className="bar" aria-hidden="true">
            <div style={{ width: '100%', background: 'var(--accent)' }} />
          </div>
          <div style={{ fontSize: 12, color: '#6B6B66' }}>Stand-in voice &amp; visuals active</div>
        </div>
        <div className="side-user">
          <span className="avatar" aria-hidden="true">
            A
          </span>
          <span className="col">
            <span style={{ fontSize: 13, fontWeight: 500 }}>Aman</span>
            <span style={{ fontSize: 12, color: '#6B6B66' }}>Workspace</span>
          </span>
        </div>
        <form action={signOutAction}>
          <button type="submit" className="side-link side-signout">
            <Svg>
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </Svg>
            Sign out
          </button>
        </form>
      </nav>

      <main className="main">
        <div className="main-inner">{children}</div>
      </main>
    </div>
  );
}
