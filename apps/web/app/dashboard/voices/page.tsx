import type { Metadata } from 'next';
import { requirePageUser } from '../../../lib/session';
import { VoicesScreen } from './voices';

export const metadata: Metadata = {
  title: 'Voices & music · AutoZenly',
  description: 'Pick default narration voice and background music mood.',
};

export default async function VoicesPage() {
  await requirePageUser();
  return <VoicesScreen />;
}
