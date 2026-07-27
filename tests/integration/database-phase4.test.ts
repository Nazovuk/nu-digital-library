import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xysuysrxtogicwixjrqz.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'dummy';

describe('Phase 4 Database Ingestion & Security RLS', () => {
  it('rejects unauthenticated execution of add_identified_book_to_library', async () => {
    const anonClient = createClient(supabaseUrl, supabaseAnonKey);

    const { error } = await anonClient.rpc('add_identified_book_to_library', {
      p_title: 'Test Book',
      p_author_name: 'Test Author',
      p_status: 'want_to_read',
    });

    expect(error).not.toBeNull();
  });

  it('rejects direct INSERT on books table by unauthenticated or ordinary clients', async () => {
    const anonClient = createClient(supabaseUrl, supabaseAnonKey);

    const { error } = await anonClient.from('books').insert({
      title: 'Hacked Book',
      primary_isbn: '9780000000000',
    });

    expect(error).not.toBeNull();
  });
});
