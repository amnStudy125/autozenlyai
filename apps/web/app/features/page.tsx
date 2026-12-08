import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('features');

export default function FeaturesPage() {
  return <SitePage slug="features" />;
}
