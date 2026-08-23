'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BookOpen, User, LogOut, Library } from 'lucide-react';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';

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
  const isLibraryActive = pathname === '/library' || pathname.startsWith('/library/');
  const isProfileActive = pathname === '/profile' || pathname.startsWith('/profile/');

  return (
    <header
      data-testid="app-header"
      className="sticky top-0 z-50 w-full border-b border-line bg-app/95 backdrop-blur-md"
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        <Link
          href={isAuthenticated ? '/library' : '/'}
          className="flex min-w-0 shrink items-center gap-2 rounded-control transition-opacity hover:opacity-90"
          aria-label={dict.branding.title}
        >
          {isAuthenticated && avatarUrl ? (
            <>
              {/* User avatar URLs may be signed/private; keep the auth shell independent of remotePatterns. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={avatarUrl}
                alt={dict.nav.profile}
                className="h-9 w-9 shrink-0 rounded-full border border-amber-500/50 object-cover"
                data-testid="header-user-avatar"
              />
            </>
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-action text-action-foreground" data-testid="header-nu-icon">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <span className="hidden truncate text-base font-bold tracking-tight text-content md:block">
            {dict.branding.title}
          </span>
        </Link>

        {/* Navigation & Actions */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {isAuthenticated && (
            <nav className="flex items-center gap-0.5 text-xs font-medium text-content-secondary sm:gap-1 sm:text-sm" aria-label={dict.branding.title}>
              <Link
                href="/library"
                aria-current={isLibraryActive ? 'page' : undefined}
                aria-label={dict.nav.library}
                data-testid="library-nav-link"
                className={cn(
                  'touch-target flex items-center justify-center gap-1.5 rounded-control px-3 transition-colors',
                  isLibraryActive
                    ? 'bg-amber-500/10 font-semibold text-amber-300'
                    : 'hover:bg-surface hover:text-content'
                )}
              >
                <Library className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{dict.nav.library}</span>
              </Link>

              <Link
                href="/profile"
                aria-current={isProfileActive ? 'page' : undefined}
                aria-label={dict.nav.profile}
                data-testid="profile-nav-link"
                className={cn(
                  'touch-target flex items-center justify-center gap-1.5 rounded-control px-3 transition-colors',
                  isProfileActive
                    ? 'bg-amber-500/10 font-semibold text-amber-300'
                    : 'hover:bg-surface hover:text-content'
                )}
              >
                <User className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{dict.nav.profile}</span>
              </Link>
            </nav>
          )}

          {/* Locale Selector */}
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={toggleLocale}
            className="text-xs"
            aria-label={`${dict.nav.toggleLanguage}: ${locale.toUpperCase()}`}
            data-testid="locale-toggle-button"
          >
            {locale.toUpperCase()}
          </Button>

          {/* Sign Out Button if Authenticated */}
          {isAuthenticated && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleSignOut}
              className="text-content-muted hover:bg-red-500/10 hover:text-red-300"
              aria-label={dict.nav.signOut}
              title={dict.nav.signOut}
              data-testid="sign-out-button"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
