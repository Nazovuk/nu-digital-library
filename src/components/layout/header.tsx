'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { getDictionary, type Locale } from '@/lib/utils/i18n';

interface HeaderProps {
  currentLocale?: Locale;
}

export function Header({ currentLocale = 'en' }: HeaderProps) {
  const [locale, setLocale] = React.useState<Locale>(currentLocale);
  const dict = getDictionary(locale);

  const toggleLocale = () => {
    const nextLocale: Locale = locale === 'en' ? 'tr' : 'en';
    setLocale(nextLocale);
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center space-x-3 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-md shadow-emerald-950">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold tracking-tight text-white">
              {dict.branding.title}
            </span>
            <span className="text-[10px] font-medium tracking-wide text-slate-400 uppercase">
              {dict.branding.attribution}
            </span>
          </div>
        </Link>

        <div className="flex items-center space-x-3">
          <Badge variant="default" className="hidden sm:inline-flex">
            {dict.nav.status}
          </Badge>

          <button
            onClick={toggleLocale}
            className="inline-flex items-center justify-center rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            aria-label="Toggle language"
          >
            {locale.toUpperCase()}
          </button>
        </div>
      </div>
    </header>
  );
}
