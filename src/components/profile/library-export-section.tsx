'use client';

import * as React from 'react';
import { Download, FileJson, FileSpreadsheet, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LibraryImportSection } from '@/components/profile/library-import-section';
import type { Dictionary } from '@/lib/utils/i18n';

type ExportFormat = 'json' | 'csv';
const DOWNLOAD_FILENAME = /filename="(nu-digital-library-\d{4}-\d{2}-\d{2}\.(?:json|csv))"/;

export function LibraryExportSection({ dict }: { dict: Dictionary }) {
  const [pendingFormat, setPendingFormat] = React.useState<ExportFormat | null>(null);
  const [result, setResult] = React.useState<'idle' | 'success' | 'error'>('idle');

  const download = async (format: ExportFormat) => {
    if (pendingFormat) return;
    setPendingFormat(format);
    setResult('idle');
    try {
      const response = await fetch(`/api/library/export?format=${format}`, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('export_failed');

      const blob = await response.blob();
      const disposition = response.headers.get('content-disposition') || '';
      const filename = DOWNLOAD_FILENAME.exec(disposition)?.[1]
        || `nu-digital-library-${new Date().toISOString().slice(0, 10)}.${format}`;
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
      setResult('success');
    } catch {
      setResult('error');
    } finally {
      setPendingFormat(null);
    }
  };

  return (
    <section
      aria-labelledby="library-export-heading"
      aria-busy={pendingFormat !== null}
      className="space-y-5 rounded-panel border border-line bg-surface p-4 shadow-card sm:p-6"
      data-testid="profile-export-section"
    >
      <div className="space-y-1">
        <h2 id="library-export-heading" className="flex items-center gap-2 text-lg font-semibold text-content">
          <Download className="h-5 w-5 text-action" aria-hidden="true" />
          {dict.profile.yourDataTitle}
        </h2>
        <p className="text-sm text-content-muted">{dict.profile.exportLibraryDescription}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-2 rounded-control border border-line bg-app p-3">
          <p className="text-xs leading-relaxed text-content-muted">{dict.profile.exportJsonDescription}</p>
          <Button
            type="button"
            onClick={() => download('json')}
            disabled={pendingFormat !== null}
            className="w-full"
            data-testid="export-json-button"
          >
            {pendingFormat === 'json' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileJson className="h-4 w-4" aria-hidden="true" />}
            {pendingFormat === 'json' ? dict.profile.preparingExport : dict.profile.exportJsonButton}
          </Button>
        </div>

        <div className="space-y-2 rounded-control border border-line bg-app p-3">
          <p className="text-xs leading-relaxed text-content-muted">{dict.profile.exportCsvDescription}</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => download('csv')}
            disabled={pendingFormat !== null}
            className="w-full"
            data-testid="export-csv-button"
          >
            {pendingFormat === 'csv' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />}
            {pendingFormat === 'csv' ? dict.profile.preparingExport : dict.profile.exportCsvButton}
          </Button>
        </div>
      </div>

      <p
        className={`min-h-5 text-sm ${result === 'error' ? 'text-rose-300' : 'text-emerald-300'}`}
        role={result === 'error' ? 'alert' : 'status'}
        aria-live="polite"
        data-testid="export-result"
      >
        {result === 'success' ? dict.profile.exportReady : result === 'error' ? dict.profile.exportFailed : ''}
      </p>

      <LibraryImportSection dict={dict} />
    </section>
  );
}
