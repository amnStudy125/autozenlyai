import type { Metadata } from 'next';
import { SettingsScreen } from './settings';

export const metadata: Metadata = {
  title: 'Settings · AutoZenly',
  description: 'Default video settings and local pipeline status.',
};

export default function SettingsPage() {
  return <SettingsScreen />;
}
