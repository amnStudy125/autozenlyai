import type { Metadata } from 'next';
import { Dashboard } from './dashboard';
import './dashboard.css';

// Sample data for now, so keep it out of search results.
export const metadata: Metadata = {
  title: 'AutoZenly · Home',
  robots: { index: false, follow: false },
};

// The signed-in home screen, built from the approved Claude Design dashboard.
// Sample data only: no login, and nothing here calls the pipeline yet.
export default function DashboardPage() {
  return <Dashboard />;
}
