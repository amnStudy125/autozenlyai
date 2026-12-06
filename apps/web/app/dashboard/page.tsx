import type { Metadata } from 'next';
import { requirePageUser } from '../../lib/session';
import { Dashboard } from './dashboard';
import './dashboard.css';

// Sample data for now, so keep it out of search results.
export const metadata: Metadata = {
  title: 'AutoZenly · Home',
  robots: { index: false, follow: false },
};

// The signed-in home screen, built from the approved Claude Design dashboard.
// Signed-in users only (others are sent to /signin).
export default async function DashboardPage() {
  await requirePageUser();
  return <Dashboard />;
}
