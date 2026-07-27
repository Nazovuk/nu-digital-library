'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

export function RouteTransitionReset() {
  const pathname = usePathname();

  useEffect(() => {
    window.scrollTo(0, 0);
    if (window.scrollX !== 0) {
      window.scrollTo(0, window.scrollY);
    }
  }, [pathname]);

  return null;
}
