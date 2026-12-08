import type { Metadata } from 'next';
import { SITE_PAGES, type SitePageSlug } from '../lib/site-pages';
import { SiteFooter, SiteHeader } from './site-nav';

export function sitePageMetadata(slug: SitePageSlug): Metadata {
  const page = SITE_PAGES[slug];
  return { title: `${page.title} · AutoZenly`, description: page.description };
}

/** A public page with the shared header and footer, until its full design lands. */
export function SitePage({ slug }: { slug: SitePageSlug }) {
  const page = SITE_PAGES[slug];
  return (
    <>
      <SiteHeader />
      <main className="wrap site-page">
        <section className="col site-page-hero">
          <span className="eyebrow">{page.eyebrow}</span>
          <h1 className="h2">{page.heading}</h1>
          <p className="lead">{page.lead}</p>
        </section>
        <ul className="site-page-grid">
          {page.points.map((point) => (
            <li key={point.title} className="card site-page-card">
              <h2>{point.title}</h2>
              <p>{point.desc}</p>
              {'href' in point && point.href ? (
                <a href={point.href} className="site-page-link">
                  Learn more →
                </a>
              ) : null}
            </li>
          ))}
        </ul>
        <section className="row site-page-cta">
          <a href="/#cta" className="btn-dark">
            Join the private beta
          </a>
          <a href="/signin" className="btn-outline">
            Sign in
          </a>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
