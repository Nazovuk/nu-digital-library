'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import type { Locale } from '@/lib/utils/i18n';

export async function updateLocaleAction(locale: Locale): Promise<{ success: boolean; error?: string }> {
  if (locale !== 'en' && locale !== 'tr') {
    return { success: false, error: 'Invalid locale' };
  }

  const cookieStore = await cookies();
  cookieStore.set('NEXT_LOCALE', locale, {
    path: '/',
    maxAge: 31536000, // 1 year
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });

  try {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      await supabase
        .from('profiles')
        .update({ preferred_language: locale })
        .eq('id', user.id);
    }
  } catch {
    // Continue even if database profile update fails (e.g. offline/unauthenticated)
  }

  revalidatePath('/', 'layout');
  return { success: true };
}
