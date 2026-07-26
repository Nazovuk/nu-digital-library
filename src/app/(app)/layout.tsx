import React from 'react';
import { createServerClient } from '@/lib/supabase/server';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { type Locale } from '@/lib/utils/i18n';

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let userLocale: Locale = 'en';
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('preferred_language')
      .eq('id', user.id)
      .single();

    if (profile?.preferred_language === 'tr' || profile?.preferred_language === 'en') {
      userLocale = profile.preferred_language;
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between selection:bg-amber-500/30">
      <Header currentLocale={userLocale} userEmail={user?.email} />
      <main className="flex-1">{children}</main>
      <Footer locale={userLocale} />
    </div>
  );
}
