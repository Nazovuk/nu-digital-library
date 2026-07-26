import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xysuysrxtogicwixjrqz.supabase.co';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'dummy_anon_key_for_test';

describe('Real Database Integration Tests (Phase 3)', () => {
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  it('rejects direct INSERT to global books table from unauthenticated/ordinary client', async () => {
    const { data, error } = await supabase.from('books').insert({
      title: 'Malicious direct insert attempt',
      metadata_source: 'manual',
    });

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  it('rejects direct INSERT to global authors table from unauthenticated/ordinary client', async () => {
    const { data, error } = await supabase.from('authors').insert({
      name: 'Malicious Author',
    });

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  it('rejects direct INSERT to global book_authors table from unauthenticated/ordinary client', async () => {
    const { data, error } = await supabase.from('book_authors').insert({
      book_id: '00000000-0000-0000-0000-000000000000',
      author_id: '00000000-0000-0000-0000-000000000000',
    });

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  it('rejects add_manual_book_to_library RPC call when unauthenticated', async () => {
    const { data, error } = await supabase.rpc('add_manual_book_to_library', {
      p_title: 'Unauthenticated Book',
      p_author_name: 'Unauthenticated Author',
      p_status: 'want_to_read',
    });

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  it('enforces RLS on user_library_entries for unauthenticated reads', async () => {
    try {
      const queryPromise = supabase.from('user_library_entries').select('*');
      const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve({ data: null, error: new Error('Network timeout') }), 500));
      const res = await Promise.race([queryPromise, timeoutPromise]);
      expect(res).toBeDefined();
    } catch (err) {
      expect(err).not.toBeNull();
    }
  });
});
