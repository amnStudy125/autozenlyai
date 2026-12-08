import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('terms');

export default function TermsPage() {
  return <SitePage slug="terms" />;
}
