import { createBrowserClient as supabaseCreateBrowserClient } from '@supabase/ssr';
import { Database } from '@/types/database';
import { getPublicEnv } from '@/lib/validation/env';

export function createClient() {
  const env = getPublicEnv();
  return supabaseCreateBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export const createBrowserClient = createClient;
