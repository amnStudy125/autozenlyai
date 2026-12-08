import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('changelog');

export default function ChangelogPage() {
  return <SitePage slug="changelog" />;
}
