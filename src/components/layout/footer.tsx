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
      className="w-full border-t border-line bg-app py-5 text-center text-xs text-content-muted"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center px-4 sm:px-6 lg:px-8">
        <p className="text-xs font-medium text-content-muted">
          {dict.footer.attribution}
        </p>
      </div>
    </footer>
  );
}
