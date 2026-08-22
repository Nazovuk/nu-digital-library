'use client';

import { PublicRouteError } from '@/components/library/public-route-error';

export default function PublicBookError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <PublicRouteError reset={reset} />;
}
