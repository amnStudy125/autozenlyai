import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('privacy');

export default function PrivacyPage() {
  return <SitePage slug="privacy" />;
}
