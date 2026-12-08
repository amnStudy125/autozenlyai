import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('about');

export default function AboutPage() {
  return <SitePage slug="about" />;
}
