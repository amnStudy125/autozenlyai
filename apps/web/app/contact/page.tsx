import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('contact');

export default function ContactPage() {
  return <SitePage slug="contact" />;
}
