import { SitePage, sitePageMetadata } from '../site-page';

export const metadata = sitePageMetadata('pricing');

export default function PricingPage() {
  return <SitePage slug="pricing" />;
}
