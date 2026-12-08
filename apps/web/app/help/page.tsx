import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('help');

export default function HelpPage() {
  return <SitePage slug="help" />;
}
