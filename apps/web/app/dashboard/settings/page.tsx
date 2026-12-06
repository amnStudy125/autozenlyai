import type { Metadata } from 'next';
import { requirePageUser } from '../../../lib/session';
import { SettingsScreen } from './settings';

export const metadata: Metadata = {
  title: 'Settings · AutoZenly',
  description: 'Default video settings and local pipeline status.',
};

export default async function SettingsPage() {
  await requirePageUser();
  return <SettingsScreen />;
}
