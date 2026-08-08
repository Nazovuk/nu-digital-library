'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BookOpen, User, LogOut, Library } from 'lucide-react';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';

interface HeaderProps {
  currentLocale?: Locale;
  userEmail?: string | null;
  avatarUrl?: string | null;
  onLocaleChange?: (locale: Locale) => void;
}

export function Header({ currentLocale = 'en', userEmail = null, avatarUrl = null, onLocaleChange }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [internalLocale, setInternalLocale] = React.useState<Locale | null>(null);
  const locale = internalLocale ?? currentLocale;
  const dict = getDictionary(locale);

  const toggleLocale = async () => {
    const nextLocale: Locale = locale === 'en' ? 'tr' : 'en';
    setInternalLocale(nextLocale);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = nextLocale;
    }
    if (onLocaleChange) {
      onLocaleChange(nextLocale);
    }
    const { updateLocaleAction } = await import('@/lib/actions/locale');
    await updateLocaleAction(nextLocale);
    router.refresh();
  };

  const handleSignOut = async () => {
    const supabase = createBrowserClient();
    await supabase.auth.signOut();
    router.push('/sign-in');
    router.refresh();
  };

  const isAuthenticated = !!userEmail;

  return (
    <header
      data-testid="app-header"
      className="sticky top-0 z-50 w-full border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-lg"
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href={isAuthenticated ? '/library' : '/'}
          className="flex items-center space-x-3 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-md"
        >
          {isAuthenticated && avatarUrl ? (
            <img
              src={avatarUrl}
              alt="Profile Avatar"
              className="h-9 w-9 rounded-full object-cover border border-amber-500/60 shadow-md"
              data-testid="header-user-avatar"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-amber-700 text-slate-950 shadow-md shadow-amber-950" data-testid="header-nu-icon">
              <BookOpen className="h-5 w-5" />
            </div>
          )}
          <div className="flex flex-col">
            <span className="text-base font-bold tracking-tight text-white">
              {dict.branding.title}
            </span>
          </div>
        </Link>

        {/* Navigation & Actions */}
        <div className="flex items-center space-x-2 sm:space-x-4">
          {isAuthenticated && (
            <nav className="flex items-center space-x-1 sm:space-x-2 text-xs sm:text-sm font-medium text-slate-300">
              <Link
                href="/library"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  pathname === '/library'
                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30 font-semibold'
                    : 'hover:bg-slate-900 hover:text-slate-100'
                }`}
              >
                <Library className="w-4 h-4" />
                <span className="hidden sm:inline">{dict.nav.library}</span>
              </Link>

              <Link
                href="/profile"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  pathname === '/profile'
                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30 font-semibold'
                    : 'hover:bg-slate-900 hover:text-slate-100'
                }`}
              >
                <User className="w-4 h-4" />
                <span className="hidden sm:inline">{dict.nav.profile}</span>
              </Link>
            </nav>
          )}

          {/* Locale Selector */}
          <button
            onClick={toggleLocale}
            className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            aria-label="Toggle language"
          >
            {locale.toUpperCase()}
          </button>

          {/* Sign Out Button if Authenticated */}
          {isAuthenticated && (
            <button
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer"
              title={dict.nav.signOut}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{dict.nav.signOut}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
