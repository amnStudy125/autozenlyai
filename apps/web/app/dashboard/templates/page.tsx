import type { Metadata } from 'next';
import { TemplatesScreen } from './templates';

export const metadata: Metadata = {
  title: 'Templates · AutoZenly',
  description: 'Choose your default video template and preview styles.',
};

export default function TemplatesPage() {
  return <TemplatesScreen />;
}
