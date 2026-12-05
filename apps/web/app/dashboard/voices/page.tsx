import type { Metadata } from 'next';
import { VoicesScreen } from './voices';

export const metadata: Metadata = {
  title: 'Voices & music · AutoZenly',
  description: 'Pick default narration voice and background music mood.',
};

export default function VoicesPage() {
  return <VoicesScreen />;
}
