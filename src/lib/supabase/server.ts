import { createServerClient as supabaseCreateServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { Database } from '@/types/database';
import { getPublicEnv } from '@/lib/validation/env';

// Polyfill minimal WebSocket constructor for server-side Node environments (< Node 22)
if (typeof window === 'undefined' && !globalThis.WebSocket) {
  // @ts-expect-error Safe server-side fallback for Supabase RealtimeClient initialization
  globalThis.WebSocket = class DummyWebSocket {};
}

export async function createClient() {
  const env = getPublicEnv();
  let cookieStore: Awaited<ReturnType<typeof cookies>> | null = null;
  try {
    cookieStore = await cookies();
  } catch {
    // Unit test context or non-RSC server context
  }

  return supabaseCreateServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore ? cookieStore.getAll() : [];
        },
        setAll(cookiesToSet) {
          if (!cookieStore) return;
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Component read-only cookie context safe catch
          }
        },
      },
    }
  );
}

export const createServerClient = createClient;
