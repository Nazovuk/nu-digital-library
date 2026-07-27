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
