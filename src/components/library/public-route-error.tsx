'use client';

import React, { useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { PublicState } from '@/components/library/public-state';
import { getDictionary, type Locale } from '@/lib/utils/i18n';

export function PublicRouteError({ reset }: { reset: () => void }) {
  const locale = useSyncExternalStore<Locale>(
    () => () => undefined,
    () => document.documentElement.lang === 'tr' ? 'tr' : 'en',
    () => 'en'
  );
  const dict = getDictionary(locale);
  return <PublicState variant="error" title={dict.share.publicLoadErrorTitle} message={dict.share.publicLoadErrorMessage} testId="public-route-error" action={<Button type="button" onClick={reset}>{dict.share.tryAgainButton}</Button>} />;
}
