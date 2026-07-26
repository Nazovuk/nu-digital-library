import * as React from 'react';
import { getDictionary, type Locale } from '@/lib/utils/i18n';

interface FooterProps {
  locale?: Locale;
}

export function Footer({ locale = 'en' }: FooterProps) {
  const dict = getDictionary(locale);

  return (
    <footer
      data-testid="app-footer"
      className="w-full border-t border-slate-800/60 bg-slate-950/60 py-6 text-center text-xs text-slate-500"
    >
      <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
        <p>{dict.footer.copyright}</p>
        <p className="text-slate-600 text-[11px]">
          NU Digital Library • {dict.branding.attribution}
        </p>
      </div>
    </footer>
  );
}
