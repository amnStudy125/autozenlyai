import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('examples');

export default function ExamplesPage() {
  return <SitePage slug="examples" />;
}
