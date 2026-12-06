import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import { signInDecision } from './lib/allow-list';
import { recordSignIn } from './lib/users-db';

/**
 * Google sign-in (Auth.js). Sessions are signed JWT cookies (AUTH_SECRET), so no session table
 * is needed. The Google app comes from AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET.
 * Only verified Google emails on AUTOZENLY_ALLOWED_EMAILS get in; others go to the waitlist.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: '/signin', error: '/signin' },
  callbacks: {
    signIn({ account, profile }) {
      return signInDecision(account?.provider, profile);
    },
  },
  events: {
    async signIn({ user }) {
      if (user.email) await recordSignIn(user.email, user.name ?? null);
    },
  },
});
