'use server';

import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import {
  libraryImportRpcBooks,
  parseLibraryImport,
  type InvalidImportItem,
  type LibraryImportErrorCode,
  type LibraryImportItemStatus,
} from '@/lib/import/library-import';

export type LibraryImportPreviewItem = {
  sourceIndex: number;
  title: string;
  author: string | null;
  isbn13: string | null;
  status: Extract<LibraryImportItemStatus, 'new' | 'already_present' | 'merge' | 'review_required' | 'invalid'>;
  reason: string | null;
  importedSharedState: boolean;
};

export type LibraryImportSummary = {
  total: number;
  newBooks: number;
  alreadyPresent: number;
  willMerge: number;
  reviewRequired: number;
  invalid: number;
};

export type LibraryImportPreviewResult =
  | { success: true; summary: LibraryImportSummary; items: LibraryImportPreviewItem[] }
  | { success: false; error: LibraryImportErrorCode | 'authentication' | 'preview_unavailable' };

export type LibraryImportResultCounts = {
  total: number;
  imported: number;
  merged: number;
  alreadyPresent: number;
  reviewRequired: number;
  skipped: number;
  failed: number;
};

export type LibraryImportExecutionResult =
  | {
      success: true;
      status: 'complete' | 'partial';
      counts: LibraryImportResultCounts;
      items: Array<{
        sourceIndex: number;
        title: string;
        status: 'imported' | 'merged' | 'already_present' | 'review_required' | 'invalid' | 'failed';
      }>;
    }
  | { success: false; error: LibraryImportErrorCode | 'authentication' | 'import_failed' };

type RpcPreviewItem = {
  sourceIndex: number;
  title: string;
  author?: string | null;
  isbn13?: string | null;
  status: 'new' | 'already_present' | 'merge' | 'review_required';
  reason?: string | null;
  importedSharedState?: boolean;
};

type RpcImportItem = {
  sourceIndex: number;
  title: string;
  status: 'imported' | 'merged' | 'already_present' | 'review_required' | 'failed';
};

function invalidPreviewItem(item: InvalidImportItem): LibraryImportPreviewItem {
  return {
    sourceIndex: item.sourceIndex,
    title: item.title,
    author: item.author,
    isbn13: item.isbn13,
    status: 'invalid',
    reason: item.reason,
    importedSharedState: false,
  };
}

function summarize(total: number, items: LibraryImportPreviewItem[]): LibraryImportSummary {
  return {
    total,
    newBooks: items.filter((item) => item.status === 'new').length,
    alreadyPresent: items.filter((item) => item.status === 'already_present').length,
    willMerge: items.filter((item) => item.status === 'merge').length,
    reviewRequired: items.filter((item) => item.status === 'review_required').length,
    invalid: items.filter((item) => item.status === 'invalid').length,
  };
}

export async function previewLibraryImportAction(raw: string): Promise<LibraryImportPreviewResult> {
  const parsed = parseLibraryImport(raw);
  if (!parsed.success) return parsed;

  const supabase = await createServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { success: false, error: 'authentication' };

  let rpcItems: RpcPreviewItem[] = [];
  if (parsed.value.books.length > 0) {
    const { data, error } = await supabase.rpc('preview_library_backup', {
      p_books: libraryImportRpcBooks(parsed.value.books),
    });
    if (error || !data || !Array.isArray(data)) return { success: false, error: 'preview_unavailable' };
    rpcItems = data as unknown as RpcPreviewItem[];
  }

  const items: LibraryImportPreviewItem[] = [
    ...rpcItems.map((item) => ({
      sourceIndex: item.sourceIndex,
      title: item.title,
      author: item.author || null,
      isbn13: item.isbn13 || null,
      status: item.status,
      reason: item.reason || null,
      importedSharedState: Boolean(item.importedSharedState),
    })),
    ...parsed.value.invalidItems.map(invalidPreviewItem),
  ].sort((a, b) => a.sourceIndex - b.sourceIndex);

  return { success: true, summary: summarize(parsed.value.totalBooks, items), items };
}

export async function importLibraryBackupAction(raw: string): Promise<LibraryImportExecutionResult> {
  const parsed = parseLibraryImport(raw);
  if (!parsed.success) return parsed;

  const supabase = await createServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { success: false, error: 'authentication' };

  let importedItems: RpcImportItem[] = [];
  if (parsed.value.books.length > 0) {
    const { data, error } = await supabase.rpc('import_library_backup', {
      p_books: libraryImportRpcBooks(parsed.value.books),
    });
    if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
      return { success: false, error: 'import_failed' };
    }
    const payload = data as unknown as { items?: RpcImportItem[] };
    if (!Array.isArray(payload.items)) return { success: false, error: 'import_failed' };
    importedItems = payload.items;
  }

  const invalidItems = parsed.value.invalidItems.map((item) => ({
    sourceIndex: item.sourceIndex,
    title: item.title,
    status: 'invalid' as const,
  }));
  const items = [...importedItems, ...invalidItems].sort((a, b) => a.sourceIndex - b.sourceIndex);
  const counts: LibraryImportResultCounts = {
    total: parsed.value.totalBooks,
    imported: items.filter((item) => item.status === 'imported').length,
    merged: items.filter((item) => item.status === 'merged').length,
    alreadyPresent: items.filter((item) => item.status === 'already_present').length,
    reviewRequired: items.filter((item) => item.status === 'review_required').length,
    skipped: items.filter((item) => item.status === 'review_required' || item.status === 'invalid').length,
    failed: items.filter((item) => item.status === 'failed').length,
  };

  revalidatePath('/library');
  revalidatePath('/profile');
  return {
    success: true,
    status: counts.reviewRequired > 0 || counts.skipped > 0 || counts.failed > 0 ? 'partial' : 'complete',
    counts,
    items,
  };
}
