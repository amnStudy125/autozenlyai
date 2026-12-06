import type { ReactNode } from 'react';
import { requirePageUser } from '../../lib/session';

// Every page under /projects needs a signed-in user on the allow-list. Each page checks too,
// since a layout is not re-run on every navigation.
export default async function ProjectsLayout({ children }: { children: ReactNode }) {
  await requirePageUser();
  return children;
}
