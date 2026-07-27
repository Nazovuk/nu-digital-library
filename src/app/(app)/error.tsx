'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, Library } from 'lucide-react';
import { APP_VERSION } from '@/lib/version';

export default function AppRouteError({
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

    console.error(`[AppRouteError:${error.digest || 'no_digest'}]`, error);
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
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center" data-testid="app-error-boundary">
      <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-6 sm:p-8 backdrop-blur-md shadow-2xl space-y-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
          <AlertTriangle className="h-7 w-7" />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isStaleChunk ? 'Application Update Detected' : 'Something Went Wrong'}
          </h2>
          <p className="text-sm text-slate-400">
            {isStaleChunk
              ? 'A new version of NU Digital Library is available. Please reload to sync your application.'
              : 'We could not complete this action. Please try again or return to your library.'}
          </p>
        </div>

        {error?.digest && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs font-mono text-slate-500">
            Reference ID: {error.digest}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            onClick={isStaleChunk ? handleHardReload : handleRetry}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors shadow-md shadow-amber-500/10 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            <span>{isStaleChunk ? 'Reload Application' : 'Try Again'}</span>
          </button>

          <Link
            href="/library"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
          >
            <Library className="h-4 w-4" />
            <span>Back to Library</span>
          </Link>
        </div>

        <div className="pt-4 border-t border-slate-800/60 text-[11px] text-slate-600">
          NU Digital Library · {APP_VERSION}
        </div>
      </div>
    </div>
  );
}
