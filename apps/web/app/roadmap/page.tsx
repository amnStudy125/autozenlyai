import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('roadmap');

export default function RoadmapPage() {
  return <SitePage slug="roadmap" />;
}
