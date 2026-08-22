'use client';

import { PublicRouteError } from '@/components/library/public-route-error';

export default function PublicLibraryError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <PublicRouteError reset={reset} />;
}
