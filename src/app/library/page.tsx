import React from 'react';
import { createServerClient } from '@/lib/supabase/server';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { Library, Plus, BookOpen, Layers } from 'lucide-react';

export default async function LibraryPage() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Fetch profile for user locale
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

  const dict = getDictionary(userLocale);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-amber-500/30">
      <Header currentLocale={userLocale} userEmail={user?.email} />

      <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-8">
        {/* Top Action & Title Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800/80 pb-6">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-3">
              <Library className="w-7 h-7 text-amber-500" />
              <span>{dict.library.title}</span>
            </h1>
            <p className="text-sm text-slate-400">{dict.library.subtitle}</p>
          </div>

          <div className="flex items-center gap-3">
            <button
              disabled
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-slate-500 font-semibold text-sm rounded-xl border border-slate-800 cursor-not-allowed opacity-75"
              title={dict.library.addBookComingSoon}
            >
              <Plus className="w-4 h-4" />
              <span>{dict.library.addBookComingSoon}</span>
            </button>
          </div>
        </div>

        {/* Status Filter Tabs Placeholder Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none text-xs sm:text-sm font-medium">
          <button
            type="button"
            className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold shadow-md shadow-amber-500/10 cursor-pointer"
          >
            {dict.library.filterAll}
          </button>
          <button
            type="button"
            className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            {dict.library.filterRead}
          </button>
          <button
            type="button"
            className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            {dict.library.filterReading}
          </button>
          <button
            type="button"
            className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            {dict.library.filterWantToRead}
          </button>
        </div>

        {/* Polished Empty State Display */}
        <div className="my-12 py-16 px-6 bg-slate-900/40 backdrop-blur-md border border-slate-800/80 rounded-3xl text-center flex flex-col items-center justify-center space-y-4 max-w-2xl mx-auto shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-700/10 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-inner">
            <BookOpen className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-semibold text-slate-100">
              {dict.library.emptyTitle}
            </h2>
            <p className="text-sm text-slate-400 max-w-md">
              {dict.library.emptySubtitle}
            </p>
          </div>
          <div className="pt-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-xs text-slate-400">
              <Layers className="w-3.5 h-3.5 text-amber-500" />
              <span>Phase 2 Protected Shell</span>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
