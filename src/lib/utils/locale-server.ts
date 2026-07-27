import { cookies } from 'next/headers';
import { createServerClient } from '@/lib/supabase/server';
import { DEFAULT_LOCALE, type Locale } from '@/lib/utils/i18n';

export async function getAppLocale(): Promise<Locale> {
  try {
    const cookieStore = await cookies();
    const cookieLocale = cookieStore.get('NEXT_LOCALE')?.value;
    if (cookieLocale === 'tr' || cookieLocale === 'en') {
      return cookieLocale;
    }
  } catch {
    // Outside request context
  }

  try {
    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('preferred_language')
        .eq('id', user.id)
        .single();
      if (profile?.preferred_language === 'tr' || profile?.preferred_language === 'en') {
        return profile.preferred_language;
      }
    }
  } catch {
    // Fallback if unauthenticated or error
  }

  return DEFAULT_LOCALE;
}
