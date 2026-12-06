import type { Metadata } from 'next';
import { requirePageUser } from '../../../lib/session';
import { ProjectEditor } from './editor';
import './editor.css';

// Sample data only for now: no pipeline behind this, so keep it out of search results.
export const metadata: Metadata = {
  title: 'AutoZenly · New video',
  robots: { index: false, follow: false },
};

// The project editor: idea → storyboard → generate → review. Built on sample data.
export default async function NewProjectPage() {
  await requirePageUser();
  return <ProjectEditor />;
}
