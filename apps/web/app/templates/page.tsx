import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('templates');

export default function TemplatesPage() {
  return <SitePage slug="templates" />;
}
