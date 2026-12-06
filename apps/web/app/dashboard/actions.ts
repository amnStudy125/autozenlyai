'use server';

import { signOut } from '../../auth';

/** Ends the session and goes back to the homepage. */
export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: '/' });
}
