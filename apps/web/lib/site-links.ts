/** Links for the public site's top nav and footer. Every link is its own page. */

export const NAV_ITEMS = [
  { href: '/features', label: 'Features' },
  { href: '/use-cases', label: 'Use cases' },
  { href: '/templates', label: 'Templates' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/affiliates', label: 'Affiliates', badge: 'Soon' },
] as const;

export const FOOTER_COLUMNS = [
  {
    heading: 'Product',
    links: [
      { href: '/features', label: 'Features' },
      { href: '/how-it-works', label: 'How it works' },
      { href: '/templates', label: 'Templates' },
      { href: '/pricing', label: 'Pricing' },
      { href: '/roadmap', label: 'Roadmap' },
      { href: '/changelog', label: 'Changelog' },
    ],
  },
  {
    heading: 'Use cases',
    links: [
      { href: '/use-cases/teachers', label: 'Teachers & courses' },
      { href: '/use-cases/creators', label: 'Creators' },
      { href: '/use-cases/marketing', label: 'Marketing & SaaS' },
      { href: '/use-cases/finance', label: 'Finance & facts' },
    ],
  },
  {
    heading: 'Compare',
    links: [
      { href: '/compare/invideo', label: 'vs InVideo' },
      { href: '/compare/pictory', label: 'vs Pictory' },
      { href: '/compare/fliki', label: 'vs Fliki' },
    ],
  },
  {
    heading: 'Resources',
    links: [
      { href: '/examples', label: 'Examples' },
      { href: '/blog', label: 'Blog' },
      { href: '/help', label: 'Help & FAQ' },
      { href: '/affiliates', label: 'Affiliate program' },
    ],
  },
  {
    heading: 'Company',
    links: [
      { href: '/about', label: 'About' },
      { href: '/contact', label: 'Contact' },
      { href: '/privacy', label: 'Privacy' },
      { href: '/terms', label: 'Terms' },
    ],
  },
] as const;
