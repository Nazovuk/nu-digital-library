import { describe, it, expect } from 'vitest';
import { publicEnvSchema, serverEnvSchema } from '../../src/lib/validation/env';

describe('Environment Schema Validation', () => {
  it('validates default public environment values', () => {
    const parsed = publicEnvSchema.parse({
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-anon-key',
    });

    expect(parsed.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3000');
    expect(parsed.NEXT_PUBLIC_SUPABASE_URL).toBe('https://example.supabase.co');
    expect(parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe('test-anon-key');
  });

  it('validates server environment variables schema', () => {
    const parsed = serverEnvSchema.parse({
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
      AI_PROVIDER: 'gemini',
    });

    expect(parsed.SUPABASE_SERVICE_ROLE_KEY).toBe('test-service-key');
    expect(parsed.AI_PROVIDER).toBe('gemini');
  });
});
