import { describe, expect, it } from 'vitest';
import {
  allowedEmails,
  isAllowedEmail,
  NOT_ALLOWED_REDIRECT,
  signInDecision,
  userIdForEmail,
} from '../lib/allow-list';

const env = { AUTOZENLY_ALLOWED_EMAILS: ' Aman@Example.com , friend@example.org,, ' };

describe('allow-list', () => {
  it('reads a comma list, ignoring case, spaces and blanks', () => {
    expect([...allowedEmails(env)]).toEqual(['aman@example.com', 'friend@example.org']);
    expect(isAllowedEmail('AMAN@example.com', env)).toBe(true);
    expect(isAllowedEmail('  friend@example.org ', env)).toBe(true);
  });

  it('refuses emails not on the list', () => {
    expect(isAllowedEmail('stranger@example.com', env)).toBe(false);
    expect(isAllowedEmail('aman@example.com.evil.io', env)).toBe(false);
    expect(isAllowedEmail('', env)).toBe(false);
    expect(isAllowedEmail(null, env)).toBe(false);
  });

  it('lets nobody in when the list is empty or missing', () => {
    expect(isAllowedEmail('aman@example.com', {})).toBe(false);
    expect(isAllowedEmail('aman@example.com', { AUTOZENLY_ALLOWED_EMAILS: '' })).toBe(false);
    expect(isAllowedEmail('aman@example.com', { AUTOZENLY_ALLOWED_EMAILS: ' , ' })).toBe(false);
  });
});

describe('signInDecision', () => {
  it('lets in a verified Google account on the list', () => {
    expect(signInDecision('google', { email: 'aman@example.com', email_verified: true }, env)).toBe(
      true,
    );
  });

  it('sends everyone else to the private-beta waitlist page', () => {
    expect(
      signInDecision('google', { email: 'stranger@example.com', email_verified: true }, env),
    ).toBe(NOT_ALLOWED_REDIRECT);
    expect(
      signInDecision('google', { email: 'aman@example.com', email_verified: false }, env),
    ).toBe(NOT_ALLOWED_REDIRECT);
    expect(signInDecision('google', { email: 'aman@example.com' }, env)).toBe(NOT_ALLOWED_REDIRECT);
    expect(signInDecision('google', undefined, env)).toBe(NOT_ALLOWED_REDIRECT);
    expect(signInDecision('google', { email: 'aman@example.com', email_verified: true }, {})).toBe(
      NOT_ALLOWED_REDIRECT,
    );
  });

  it('refuses any provider other than Google', () => {
    expect(signInDecision('github', { email: 'aman@example.com', email_verified: true }, env)).toBe(
      false,
    );
    expect(signInDecision(undefined, undefined, env)).toBe(false);
  });
});

describe('userIdForEmail', () => {
  it('gives the same 24-hex id for the same account, whatever the case', () => {
    const id = userIdForEmail('Aman@Example.com');
    expect(id).toMatch(/^[0-9a-f]{24}$/);
    expect(userIdForEmail(' aman@example.com ')).toBe(id);
    expect(userIdForEmail('friend@example.org')).not.toBe(id);
  });
});
