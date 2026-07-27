'use client';

import React, { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { APP_VERSION } from '@/lib/version';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const errorStr = (error?.message || '').toLowerCase();
  const isStaleChunk =
    errorStr.includes('chunk') ||
    errorStr.includes('loading') ||
    errorStr.includes('failed to fetch') ||
    errorStr.includes('rsc');

  useEffect(() => {
    if (isStaleChunk) {
      const reloaded = sessionStorage.getItem('pwa_stale_reload_attempted');
      if (!reloaded) {
        sessionStorage.setItem('pwa_stale_reload_attempted', 'true');
        window.location.reload();
        return;
      }
    }

    console.error(`[RootError:${error.digest || 'no_digest'}]`, error);
  }, [error, isStaleChunk]);

  const handleRetry = () => {
    sessionStorage.removeItem('pwa_stale_reload_attempted');
    reset();
  };

  const handleHardReload = () => {
    sessionStorage.removeItem('pwa_stale_reload_attempted');
    window.location.reload();
  };

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center space-y-4 px-4 text-center" data-testid="root-error-boundary">
      <h2 className="text-xl font-bold text-white">
        {isStaleChunk ? 'Application Update Detected' : 'Something went wrong'}
      </h2>
      <p className="max-w-md text-sm text-slate-400">
        {isStaleChunk
          ? 'A new version of NU Digital Library is available. Please reload to sync.'
          : 'An unexpected error occurred in NU Digital Library.'}
      </p>
      {error?.digest && (
        <div className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-mono text-slate-500">
          Ref: {error.digest}
        </div>
      )}
      <div className="flex items-center gap-3 pt-2">
        <Button onClick={isStaleChunk ? handleHardReload : handleRetry} variant="default">
          {isStaleChunk ? 'Reload App' : 'Try again'}
        </Button>
      </div>
      <div className="text-[10px] text-slate-600">NU Digital Library · {APP_VERSION}</div>
    </div>
  );
}
