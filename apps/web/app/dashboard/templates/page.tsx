import type { Metadata } from 'next';
import { requirePageUser } from '../../../lib/session';
import { TemplatesScreen } from './templates';

export const metadata: Metadata = {
  title: 'Templates · AutoZenly',
  description: 'Choose your default video template and preview styles.',
};

export default async function TemplatesPage() {
  await requirePageUser();
  return <TemplatesScreen />;
}
