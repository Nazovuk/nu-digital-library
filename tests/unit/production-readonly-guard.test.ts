import { describe, expect, it } from 'vitest';
import { isForbiddenProductionMutation, sanitizeTarget } from '../../tests/e2e-prod/support/mutation-firewall';

describe('production read-only mutation firewall', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('blocks %s to the production app', (method) => {
    expect(isForbiddenProductionMutation(method, 'https://nu-digital-library.vercel.app/library?secret=value')).toBe(true);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('blocks %s to Supabase data APIs', (method) => {
    expect(isForbiddenProductionMutation(method, 'https://example.supabase.co/rest/v1/user_library_entries?user_id=eq.secret')).toBe(true);
  });

  it('allows GET requests and the authentication refresh endpoint', () => {
    expect(isForbiddenProductionMutation('GET', 'https://nu-digital-library.vercel.app/library')).toBe(false);
    expect(isForbiddenProductionMutation('POST', 'https://example.supabase.co/auth/v1/token?grant_type=refresh_token')).toBe(false);
  });

  it('removes query strings from reported targets', () => {
    expect(sanitizeTarget('https://example.supabase.co/rest/v1/books?apikey=secret')).toBe(
      'https://example.supabase.co/rest/v1/books'
    );
  });
});
