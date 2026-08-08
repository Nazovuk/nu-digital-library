import React from 'react';
import { createServerClient } from '@/lib/supabase/server';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { getAppLocale } from '@/lib/utils/locale-server';
import { RouteTransitionReset } from '@/components/layout/route-transition-reset';

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let avatarUrl: string | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('avatar_url')
      .eq('id', user.id)
      .single();
    avatarUrl = profile?.avatar_url || null;
  }

  const userLocale = await getAppLocale();

  return (
    <div className="flex min-h-screen flex-col justify-between selection:bg-amber-500/30">
      <RouteTransitionReset />
      <Header currentLocale={userLocale} userEmail={user?.email} avatarUrl={avatarUrl} />
      <main className="flex-1 w-full max-w-full overflow-x-clip">{children}</main>
      <Footer locale={userLocale} />
    </div>
  );
}
