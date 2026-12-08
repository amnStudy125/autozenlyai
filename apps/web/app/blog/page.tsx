import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('blog');

export default function BlogPage() {
  return <SitePage slug="blog" />;
}
