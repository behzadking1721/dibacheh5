import { describe, expect, test } from 'bun:test';
import { normalizeEmail, sessionMatchesConfig, type AuthSession } from './supabase';

const jwt = (payload: Record<string, unknown>): string => {
  const encode = (value: unknown) => btoa(JSON.stringify(value))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'none' })}.${encode(payload)}.signature`;
};

const session = (payload: Record<string, unknown>): AuthSession => ({
  accessToken: jwt(payload),
  refreshToken: 'refresh',
  expiresAt: 9999999999,
  user: { id: 'user-1', email: 'Behzad@example.com' },
});

describe('dibacheh auth session guard', () => {
  const config = { url: 'https://pnjxckzruwwqqleguchj.supabase.co', anonKey: 'publishable' };

  test('accepts only a JWT issued by the configured project for the same user', () => {
    expect(sessionMatchesConfig(session({
      sub: 'user-1', email: 'behzad@example.com', ref: 'pnjxckzruwwqqleguchj',
      iss: 'https://pnjxckzruwwqqleguchj.supabase.co/auth/v1',
    }), config)).toBe(true);
    expect(sessionMatchesConfig(session({
      sub: 'user-1', email: 'behzad@example.com', ref: 'anotherproject',
      iss: 'https://anotherproject.supabase.co/auth/v1',
    }), config)).toBe(false);
    expect(sessionMatchesConfig(session({
      sub: 'someone-else', email: 'behzad@example.com', ref: 'pnjxckzruwwqqleguchj',
    }), config)).toBe(false);
  });

  test('normalizes email before auth requests', () => {
    expect(normalizeEmail('  Behzad@Example.COM ')).toBe('behzad@example.com');
  });
});
