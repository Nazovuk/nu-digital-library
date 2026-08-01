import { createClient } from '@supabase/supabase-js';
import { Database } from '@/types/database';
import { getServerEnv } from '@/lib/validation/env';

// Polyfill minimal WebSocket constructor for server-side Node environments (< Node 22)
if (typeof window === 'undefined' && !globalThis.WebSocket) {
  // @ts-expect-error Safe server-side fallback for Supabase RealtimeClient initialization
  globalThis.WebSocket = class DummyWebSocket {};
}

export function createAdminClient() {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient must only be called on the server side.');
  }

  const env = getServerEnv();

  if (typeof process !== 'undefined' && (process.env.NODE_ENV === 'test' || process.env.VITEST)) {
    const targetUrl = env.NEXT_PUBLIC_SUPABASE_URL || '';
    if (targetUrl.includes('supabase.co') && !process.env.ALLOW_PRODUCTION_TEST_OVERRIDE) {
      throw new Error(
        'FATAL SECURITY GUARD: Refusing to execute automated tests against production Supabase instance. Set TEST_SUPABASE_URL or run against local database.'
      );
    }
  }

  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is required for admin database operations.'
    );
  }

  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
