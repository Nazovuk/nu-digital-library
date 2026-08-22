'use client';

import * as React from 'react';
import { AlertTriangle, FileJson, Loader2, RotateCcw, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import {
  importLibraryBackupAction,
  previewLibraryImportAction,
  type LibraryImportExecutionResult,
  type LibraryImportPreviewResult,
} from '@/lib/actions/library-import';
import { LIBRARY_IMPORT_MAX_BYTES } from '@/lib/import/library-import';
import type { Dictionary } from '@/lib/utils/i18n';

type ImportError = Exclude<LibraryImportPreviewResult, { success: true }>['error'] | 'import_failed';

function errorMessage(dict: Dictionary, error: ImportError): string {
  if (error === 'file_too_large') return dict.profile.importFileTooLarge;
  if (error === 'invalid_json') return dict.profile.importInvalidJson;
  if (error === 'unsupported_version') return dict.profile.importUnsupportedVersion;
  if (error === 'invalid_structure') return dict.profile.importMalformed;
  if (error === 'authentication') return dict.profile.importAuthenticationRequired;
  if (error === 'preview_unavailable') return dict.profile.importPreviewUnavailable;
  if (error === 'import_failed') return dict.profile.importFailed;
  return dict.profile.importUnsupportedFile;
}

export function LibraryImportSection({ dict }: { dict: Dictionary }) {
  const [raw, setRaw] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState('');
  const [preview, setPreview] = React.useState<Extract<LibraryImportPreviewResult, { success: true }> | null>(null);
  const [result, setResult] = React.useState<Extract<LibraryImportExecutionResult, { success: true }> | null>(null);
  const [error, setError] = React.useState<ImportError | null>(null);
  const [pending, setPending] = React.useState<'preview' | 'import' | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const confirmRef = React.useRef<HTMLButtonElement>(null);

  const reset = () => {
    setRaw(null);
    setFileName('');
    setPreview(null);
    setResult(null);
    setError(null);
    setConfirmOpen(false);
  };

  const chooseFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setPreview(null);
    setResult(null);
    setError(null);
    if (!file || !file.name.toLocaleLowerCase('und').endsWith('.json')) {
      setRaw(null);
      setFileName('');
      setError('unsupported_file');
      return;
    }
    if (file.size > LIBRARY_IMPORT_MAX_BYTES) {
      setRaw(null);
      setFileName(file.name);
      setError('file_too_large');
      return;
    }
    try {
      setRaw(await file.text());
      setFileName(file.name);
    } catch {
      setRaw(null);
      setFileName(file.name);
      setError('unsupported_file');
    }
  };

  const runPreview = async () => {
    if (!raw || pending) return;
    setPending('preview');
    setError(null);
    setResult(null);
    try {
      const next = await previewLibraryImportAction(raw);
      if (next.success) setPreview(next);
      else {
        setPreview(null);
        setError(next.error);
      }
    } catch {
      setPreview(null);
      setError('preview_unavailable');
    } finally {
      setPending(null);
    }
  };

  const runImport = async () => {
    if (!raw || pending) return;
    setPending('import');
    setError(null);
    try {
      const next = await importLibraryBackupAction(raw);
      if (next.success) {
        setResult(next);
        setConfirmOpen(false);
        const refreshed = await previewLibraryImportAction(raw);
        if (refreshed.success) setPreview(refreshed);
      } else {
        setError(next.error);
      }
    } catch {
      setError('import_failed');
    } finally {
      setPending(null);
    }
  };

  const reviewItems = preview?.items.filter((item) => item.status === 'review_required' || item.status === 'invalid') || [];
  const safeCount = preview ? preview.summary.newBooks + preview.summary.willMerge + preview.summary.alreadyPresent : 0;
  const summaryRows = preview ? [
    [dict.profile.importBooksInFile, preview.summary.total],
    [dict.profile.importNewBooks, preview.summary.newBooks],
    [dict.profile.importAlreadyPresent, preview.summary.alreadyPresent],
    [dict.profile.importWillMerge, preview.summary.willMerge],
    [dict.profile.importNeedsReview, preview.summary.reviewRequired],
    [dict.profile.importInvalid, preview.summary.invalid],
  ] as const : [];

  return (
    <div className="space-y-4 border-t border-line pt-5" data-testid="profile-import-section" aria-busy={pending !== null}>
      <div className="space-y-1">
        <h3 className="flex items-center gap-2 text-base font-semibold text-content">
          <Upload className="h-5 w-5 text-action" aria-hidden="true" />
          {dict.profile.importLibraryTitle}
        </h3>
        <p className="text-sm leading-relaxed text-content-muted">{dict.profile.importLibraryDescription}</p>
      </div>

      <div className="space-y-3 rounded-control border border-line bg-app p-3 sm:p-4">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
          <label htmlFor="library-import-file" className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-control border border-line-strong bg-surface-elevated px-4 text-sm font-semibold text-content transition-colors hover:bg-slate-700 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-action">
            <FileJson className="h-4 w-4 text-action" aria-hidden="true" />
            {raw ? dict.profile.importReplaceFile : dict.profile.importChooseFile}
          </label>
          <input
            id="library-import-file"
            type="file"
            accept=".json,application/json"
            onChange={chooseFile}
            disabled={pending !== null}
            className="sr-only"
            aria-describedby="library-import-help"
          />
          {fileName && <span className="min-w-0 break-all text-xs text-content-secondary" data-testid="import-file-name">{fileName}</span>}
        </div>
        <p id="library-import-help" className="text-xs leading-relaxed text-content-muted">{dict.profile.importFileHelp}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" onClick={runPreview} disabled={!raw || pending !== null} className="w-full sm:w-auto" data-testid="preview-import-button">
            {pending === 'preview' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileJson className="h-4 w-4" aria-hidden="true" />}
            {pending === 'preview' ? dict.profile.importPreviewing : dict.profile.importPreviewButton}
          </Button>
          {(raw || preview || result || error) && (
            <Button type="button" variant="ghost" onClick={reset} disabled={pending !== null} className="w-full sm:w-auto" data-testid="reset-import-button">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />{dict.profile.importResetButton}
            </Button>
          )}
        </div>
      </div>

      {preview && (
        <div className="space-y-4" data-testid="import-preview">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {summaryRows.map(([label, count]) => (
              <div key={label} className="min-w-0 rounded-control border border-line bg-app p-3">
                <span className="block break-words text-xs text-content-muted">{label}</span>
                <strong className="mt-1 block text-xl text-content">{count}</strong>
              </div>
            ))}
          </div>

          {reviewItems.length > 0 && (
            <div className="space-y-3 rounded-control border border-amber-500/30 bg-amber-500/10 p-3" data-testid="import-review-items">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <div><h4 className="text-sm font-semibold text-amber-200">{dict.profile.importReviewTitle}</h4><p className="text-xs leading-relaxed text-amber-100/80">{dict.profile.importReviewDescription}</p></div>
              </div>
              <ul className="max-h-52 space-y-2 overflow-y-auto">
                {reviewItems.map((item) => (
                  <li key={`${item.sourceIndex}-${item.title}`} className="rounded-control border border-amber-500/20 bg-slate-950/20 p-2 text-xs">
                    <strong className="block break-words text-content">{item.title}</strong>
                    <span className="block break-words text-content-muted">{[item.author, item.isbn13].filter(Boolean).join(' · ') || item.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs leading-relaxed text-content-muted">{dict.profile.importSharedNotice}</p>
          <Button type="button" onClick={() => setConfirmOpen(true)} disabled={safeCount === 0 || pending !== null} className="w-full sm:w-auto" data-testid="open-import-confirmation">
            <Upload className="h-4 w-4" aria-hidden="true" />{dict.profile.importConfirmButton}
          </Button>
        </div>
      )}

      <div className="min-h-5" aria-live="polite">
        {error && <p role="alert" className="text-sm text-rose-300" data-testid="import-error">{errorMessage(dict, error)}</p>}
        {result && <p role="status" className="text-sm text-emerald-300" data-testid="import-result">{result.status === 'complete' ? dict.profile.importComplete : dict.profile.importPartial}</p>}
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => { if (!pending) setConfirmOpen(false); }}
        titleId="library-import-confirm-title"
        descriptionId="library-import-confirm-description"
        initialFocusRef={confirmRef}
        closeOnOverlay={pending === null}
        panelClassName="max-w-lg p-4 sm:p-6"
        testId="library-import-confirm-dialog"
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <h3 id="library-import-confirm-title" className="text-lg font-semibold text-content">{dict.profile.importConfirmTitle}</h3>
            <p id="library-import-confirm-description" className="text-sm leading-relaxed text-content-muted">{dict.profile.importConfirmDescription}</p>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => setConfirmOpen(false)} disabled={pending !== null} className="w-full sm:w-auto">{dict.profile.importCancelButton}</Button>
            <Button ref={confirmRef} type="button" onClick={runImport} disabled={pending !== null} className="w-full sm:w-auto" data-testid="confirm-library-import">
              {pending === 'import' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {pending === 'import' ? dict.profile.importRunning : dict.profile.importConfirmButton}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
