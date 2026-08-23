'use server';

import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getProviderAdapter } from '@/lib/providers/registry';
import type { ProviderId } from '@/lib/providers/types';
import { decryptProviderSecret } from '@/lib/security/encryption';
import { z } from 'zod';
import type { Database } from '@/types/database';
import {
  resolveBarcodeEditionContext,
  searchBookCandidates,
  identifyBookFromCover,
  mirrorProviderCoverToStorage,
} from '@/lib/services/books/provider';
import {
  areAllMetadataProvidersUnavailable,
  buildMetadataEnrichmentPlan,
  collectMetadataEnrichmentEvidence,
  type EnrichmentFieldName,
  type MetadataEnrichmentContext,
} from '@/lib/services/books/metadata-enrichment';
import { reconcileSingleCoverEvidence, isQualityGatePassed, sanitizeDescription } from '@/lib/services/books/normalization';
import {
  resolveSingleBookOrchestrated,
  type SingleBookResolutionTrace,
  type VisionRecoveryCallback,
} from '@/lib/services/books/single-book-orchestrator';
import { normalizeCoverUrl, isAllowedCoverUrl } from '@/lib/services/books/ssrf-guard';
import { isValidLibraryCoverUrl } from '@/lib/services/bookshelf/cover-gate';
import type {
  BookCandidate,
  IdentifiedBookSelection,
  AddIdentifiedBookResult,
  BarcodeWorkFallbackResult,
  SingleCoverIdentityEvidence,
} from '@/lib/services/books/types';

type BookStatus = Database['public']['Enums']['book_status'];

// ============================================================
// 1. ADD MANUAL BOOK VIA RPC
// ============================================================
const addBookSchema = z.object({
  title: z.string().trim().min(1, 'Book title is required'),
  authorName: z.string().trim().min(1, 'Author name is required'),
  status: z.enum(['read', 'reading', 'want_to_read']).default('want_to_read'),
  publicationYear: z.coerce.number().int().min(1000).max(2100).nullable().optional(),
  coverStoragePath: z.string().nullable().optional(),
});

export type AddBookResult = {
  success: boolean;
  ok?: boolean;
  entryId?: string;
  referenceId?: string;
  messageKey?: string;
  error?: string;
};

export async function addBookToLibrary(formData: FormData): Promise<AddBookResult> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, ok: false, error: 'Authentication required' };

  let coverUrl: string | null = null;
  const coverFile = formData.get('cover') as File | null;
  if (coverFile && coverFile.size > 0) {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(coverFile.type)) {
      return { success: false, ok: false, error: 'Cover must be JPEG, PNG, or WebP.' };
    }
    if (coverFile.size > 5 * 1024 * 1024) {
      return { success: false, ok: false, error: 'Cover must be under 5 MB.' };
    }

    const ext = coverFile.type === 'image/jpeg' ? 'jpg' : coverFile.type === 'image/png' ? 'png' : 'webp';
    const safeFilename = `${user.id}/${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('book-covers')
      .upload(safeFilename, coverFile, {
        contentType: coverFile.type,
        upsert: false,
      });

    if (uploadError) {
      return { success: false, ok: false, error: 'Cover upload failed. Please try again.' };
    }

    coverUrl = safeFilename;
  }

  const parsed = addBookSchema.safeParse({
    title: formData.get('title'),
    authorName: formData.get('authorName'),
    status: formData.get('status') || 'want_to_read',
    publicationYear: formData.get('publicationYear') || null,
    coverStoragePath: coverUrl ?? undefined,
  });

  if (!parsed.success) {
    if (coverUrl) {
      await supabase.storage.from('book-covers').remove([coverUrl]);
    }
    const firstError = parsed.error.issues[0]?.message || 'Invalid input';
    return { success: false, ok: false, error: firstError };
  }

  const { title, authorName, status, publicationYear, coverStoragePath } = parsed.data;

  let dbCoverUrl: string | null = null;
  if (coverStoragePath) {
    const { data: publicUrlData } = supabase.storage
      .from('book-covers')
      .getPublicUrl(coverStoragePath);
    dbCoverUrl = publicUrlData.publicUrl;
  }

  const { data: entryId, error: rpcError } = await supabase.rpc('add_manual_book_to_library', {
    p_title: title,
    p_author_name: authorName,
    p_status: status as BookStatus,
    p_publication_year: publicationYear ?? undefined,
    p_cover_url: dbCoverUrl ?? undefined,
  });

  if (rpcError) {
    if (coverUrl) {
      await supabase.storage.from('book-covers').remove([coverUrl]);
    }
    return { success: false, ok: false, error: rpcError.message || 'Failed to add book.' };
  }

  revalidatePath('/library');
  return { success: true, ok: true, entryId: entryId as string, referenceId: entryId as string };
}

// ============================================================
// 2. SEARCH & BARCODE RESOLUTION ACTIONS
// ============================================================

export async function lookupIsbnAction(isbn: string): Promise<{
  success: boolean;
  results: BarcodeWorkFallbackResult[];
  error?: string;
}> {
  try {
    const results = await resolveBarcodeEditionContext(isbn);
    const top = results[0]?.providerCandidate;
    console.log(
      `[BarcodeExactResolution] actionName=lookupIsbnAction isbn=${isbn} resultCount=${results.length} topTitle="${top?.title || ''}" topAuthor="${top?.authors?.[0] || ''}" topIsbn13="${top?.isbn13 || ''}" topHasCover=${Boolean(top?.coverUrl)} topCoverUrl="${top?.coverUrl || ''}" topMatchType="${top?.matchType || ''}"`
    );
    return { success: true, results };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'ISBN lookup failed';
    console.warn(`[BarcodeExactResolution] actionName=lookupIsbnAction isbn=${isbn} ERROR="${msg}"`);
    return { success: false, results: [], error: msg };
  }
}

export async function resolveBarcodeEditionContextAction(
  isbn: string,
  hints?: { title?: string; author?: string }
): Promise<{
  success: boolean;
  results: BarcodeWorkFallbackResult[];
  error?: string;
}> {
  try {
    const results = await resolveBarcodeEditionContext(isbn, hints);
    const top = results[0]?.providerCandidate;
    console.log(
      `[BarcodeExactResolution] actionName=resolveBarcodeEditionContextAction isbn=${isbn} resultCount=${results.length} topTitle="${top?.title || ''}" topAuthor="${top?.authors?.[0] || ''}" topIsbn13="${top?.isbn13 || ''}" topHasCover=${Boolean(top?.coverUrl)} topCoverUrl="${top?.coverUrl || ''}" topMatchType="${top?.matchType || ''}"`
    );
    return { success: true, results };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Barcode edition resolution failed';
    console.warn(`[BarcodeExactResolution] actionName=resolveBarcodeEditionContextAction isbn=${isbn} ERROR="${msg}"`);
    return { success: false, results: [], error: msg };
  }
}

export async function searchBookCandidatesAction(query: string): Promise<{
  success: boolean;
  candidates: BookCandidate[];
  error?: string;
}> {
  try {
    const candidates = await searchBookCandidates(query);
    return { success: true, candidates };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Search failed';
    return { success: false, candidates: [], error: msg };
  }
}

export async function identifyBookFromCoverAction(input: {
  ocrText?: string;
  title?: string;
  author?: string;
}): Promise<{
  success: boolean;
  candidates: BookCandidate[];
  error?: string;
}> {
  try {
    if (!isQualityGatePassed(input.title, input.author)) {
      return {
        success: false,
        candidates: [],
        error: 'No reliable match found.',
      };
    }
    const candidates = await identifyBookFromCover(input);
    if (candidates.length === 0) {
      return {
        success: false,
        candidates: [],
        error: 'No reliable match found.',
      };
    }
    return { success: true, candidates };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Cover identification failed';
    return { success: false, candidates: [], error: msg };
  }
}

// ============================================================
// 3. SINGLE COVER DETERMINISTIC-FIRST ORCHESTRATED ACTION
// ============================================================

export async function analyzeSingleCoverPhotoAction(input: {
  base64Image?: string | null;
  ocrData?: {
    rawText: string;
    lines: string[];
    confidence: number;
  } | null;
  userCorrections?: {
    title?: string;
    author?: string;
    translator?: string;
  } | null;
}): Promise<{
  success: boolean;
  evidence: SingleCoverIdentityEvidence;
  candidates: BookCandidate[];
  trace: SingleBookResolutionTrace;
  error?: string;
}> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  const visionRecovery: VisionRecoveryCallback = async (recoveryInput) => {
    if (!recoveryInput.base64Image) return null;

    let providerId: ProviderId = (process.env.AI_PROVIDER as ProviderId) || 'gemini';
    let apiKey: string | undefined = process.env.AI_API_KEY || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY;

    if (user) {
      const adminClient = createAdminClient();
      const { data: userCred } = await adminClient
        .from('user_provider_credentials')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (userCred && userCred.encrypted_key && userCred.iv && userCred.auth_tag) {
        try {
          const decrypted = decryptProviderSecret(
            userCred.encrypted_key,
            userCred.iv,
            userCred.auth_tag,
            userCred.key_version
          );
          if (decrypted) {
            providerId = (userCred.provider_id as ProviderId) || 'gemini';
            apiKey = decrypted;
          }
        } catch {
          // Fall back to server default
        }
      }
    }

    if (!apiKey) return null;

    try {
      const adapter = getProviderAdapter(providerId);
      if (!adapter) return null;

      const cleanBase64 = recoveryInput.base64Image.replace(/^data:image\/\w+;base64,/, '');
      const imageBuffer = Buffer.from(cleanBase64, 'base64');

      if (typeof adapter.analyzeSingleCoverVision === 'function') {
        const coverRes = await adapter.analyzeSingleCoverVision(imageBuffer, apiKey);
        if (coverRes && (coverRes.title || coverRes.author)) {
          return {
            title: coverRes.title,
            author: coverRes.author,
            translator: coverRes.translator,
            publisher: coverRes.publisher,
            language: coverRes.languageHint,
            visibleText: coverRes.title ? [coverRes.title] : [],
            confidence: coverRes.confidence,
          };
        }
      }

      if (typeof adapter.analyzeBookshelfVision === 'function') {
        const shelfRes = await adapter.analyzeBookshelfVision(imageBuffer, apiKey);
        if (shelfRes && shelfRes.spines && shelfRes.spines.length > 0) {
          const topSpine = shelfRes.spines[0];
          const spineText = Array.isArray(topSpine.visibleText)
            ? topSpine.visibleText
            : typeof topSpine.visibleText === 'string'
            ? [topSpine.visibleText]
            : [];
          return {
            title: topSpine.proposedTitle || topSpine.title || null,
            author: topSpine.proposedAuthor || topSpine.author || null,
            translator: null,
            publisher: topSpine.proposedPublisher || null,
            language: topSpine.proposedLanguage || null,
            visibleText: spineText,
            confidence: topSpine.overallConfidence || 80,
          };
        }
      }
    } catch {
      // Vision recovery error safely returns null
    }
    return null;
  };

  try {
    const outcome = await resolveSingleBookOrchestrated({
      source: 'cover',
      ocrData: input.ocrData,
      userCorrections: input.userCorrections,
      base64Image: input.base64Image,
      visionRecovery,
    });

    console.log('[SingleCoverResolution]', {
      event: 'single_cover_resolution',
      source: 'cover',
      ocrTitleLength: input.ocrData?.lines?.[0]?.length || 0,
      recoveryRequired: outcome.trace.geminiInvoked,
      recoveryReason: outcome.trace.geminiReason,
      visionInvoked: outcome.trace.geminiInvoked,
      postVisionCandidateCount: outcome.candidates.length,
      finalStrategy: outcome.trace.finalStrategy,
    });

    return {
      success: true,
      evidence: outcome.evidence,
      candidates: outcome.candidates,
      trace: outcome.trace,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Single cover analysis failed';
    return {
      success: false,
      evidence: reconcileSingleCoverEvidence({ ocr: input.ocrData || null }),
      candidates: [],
      trace: {
        source: 'cover',
        deterministicSteps: [],
        deterministicConfidence: null,
        geminiInvoked: false,
        geminiReason: null,
        finalStrategy: 'manual_required',
      },
      error: msg,
    };
  }
}

// ============================================================
// 4. ADD IDENTIFIED BOOK VIA RPC
// ============================================================
export async function addIdentifiedBookAction(
  selection: IdentifiedBookSelection
): Promise<AddIdentifiedBookResult> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  if (!selection) {
    console.warn('[LibraryAddResolution] validationStage=payload_null rejectionReason=payload_missing');
    return { success: false, error: 'Invalid candidate selection.' };
  }

  const cand = selection.candidate;

  // Extract Title (overrideTitle taking precedence over cand.title)
  const title = selection.overrideTitle?.trim() || cand?.title?.trim() || null;
  if (!title) {
    console.warn('[LibraryAddResolution] validationStage=title_check rejectionReason=missing_title', {
      hasSelection: Boolean(selection),
      hasCandidate: Boolean(cand),
      overrideTitle: selection.overrideTitle,
    });
    return { success: false, error: 'Invalid candidate selection.' };
  }

  // Extract Author (overrideAuthor taking precedence over cand.authors[0])
  const authorName = selection.overrideAuthor?.trim() || (cand?.authors && cand.authors.length > 0 ? cand.authors[0].trim() : null) || 'Unknown Author';

  // Extract Reading Status (selection.status || selection.readingStatus)
  const readingStatus = selection.status || selection.readingStatus || 'want_to_read';
  const readAt = selection.readAt || undefined;

  // Extract ISBNs (selectedIsbn taking precedence over candidate ISBNs)
  const selectedIsbn = selection.selectedIsbn?.trim() || cand?.isbn13?.trim() || cand?.isbn10?.trim() || null;
  const isbn13 = cand?.isbn13 || (selectedIsbn && selectedIsbn.length === 13 ? selectedIsbn : null);
  const isbn10 = cand?.isbn10 || (selectedIsbn && selectedIsbn.length === 10 ? selectedIsbn : null);
  const finalIsbn13 = isbn13 || (selectedIsbn && selectedIsbn.length !== 10 ? selectedIsbn : null);

  // Extract Cover URL (userCapturedCoverPath > candidateCoverUrl > cand.coverUrl)
  const rawCoverUrl = selection.userCapturedCoverPath || selection.candidateCoverUrl || cand?.coverUrl || null;

  let validatedCoverUrl: string | null = null;
  if (rawCoverUrl) {
    try {
      const normalized = normalizeCoverUrl(rawCoverUrl);
      if (normalized && isAllowedCoverUrl(normalized).valid && isValidLibraryCoverUrl(normalized)) {
        validatedCoverUrl = normalized;
      }
    } catch {
      validatedCoverUrl = null;
    }
  }

  // Provider and metadata source
  const provider = selection.provider || cand?.provider || 'manual';
  const providerId = selection.providerId || cand?.providerId || undefined;

  console.log('[LibraryAddResolution]', {
    source: 'add_identified_book_action',
    candidateProvider: provider,
    candidateHasProviderId: Boolean(providerId),
    candidateHasIsbn13: Boolean(finalIsbn13),
    candidateHasIsbn10: Boolean(isbn10),
    candidateHasCover: Boolean(validatedCoverUrl),
    candidateHasTitle: Boolean(title),
    candidateHasAuthors: Boolean(authorName && authorName !== 'Unknown Author'),
    validationStage: 'passed',
    validationResult: 'accepted',
  });

  try {
    const { data: entryId, error: rpcError } = await supabase.rpc('add_identified_book_to_library', {
      p_title: title,
      p_author_name: authorName,
      p_status: readingStatus as BookStatus,
      p_publication_year: cand?.publicationYear || undefined,
      p_cover_url: validatedCoverUrl ?? undefined,
      p_isbn_13: finalIsbn13 ?? undefined,
      p_isbn_10: isbn10 ?? undefined,
      p_publisher: cand?.publisher || undefined,
      p_language: cand?.language || undefined,
      p_description: cand?.description ? sanitizeDescription(cand.description) || undefined : undefined,
      p_metadata_source: provider,
      p_external_source_id: providerId,
      p_read_at: readAt,
    });

    if (rpcError) {
      console.warn('[LibraryAddResolution] persistenceInvoked=true rpcSucceeded=false error=', rpcError.message);
      return { success: false, error: rpcError.message || 'Failed to add identified book.' };
    }

    console.log('[LibraryAddResolution] persistenceInvoked=true rpcSucceeded=true entryId=', entryId);
    revalidatePath('/library');
    return { success: true, entryId: entryId as string };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Database operation failed.';
    console.warn('[LibraryAddResolution] persistenceInvoked=true rpcSucceeded=false exception=', msg);
    return { success: false, error: msg };
  }
}

// ============================================================
// 5. ENTRY UPDATE & REMOVAL ACTIONS
// ============================================================
const updateStatusSchema = z.object({
  entryId: z.string().uuid(),
  status: z.enum(['read', 'reading', 'want_to_read', 'to_buy']),
});

export type BulkLibraryAction = 'add_category' | 'remove_category' | 'change_status' | 'delete';

export type BulkLibraryMutationResult = {
  success: boolean;
  status: 'success' | 'no_change' | 'error';
  action?: BulkLibraryAction;
  affectedCount: number;
  error?: 'authentication' | 'invalid_selection' | 'invalid_category' | 'invalid_status' | 'database';
};

const bulkLibraryMutationSchema = z.object({
  entryIds: z.array(z.string().uuid()).min(1).max(100),
  action: z.enum(['add_category', 'remove_category', 'change_status', 'delete']),
  categoryId: z.string().uuid().nullable().optional(),
  status: z.enum(['read', 'reading', 'want_to_read', 'to_buy']).nullable().optional(),
}).superRefine((value, context) => {
  if (new Set(value.entryIds).size !== value.entryIds.length) {
    context.addIssue({ code: 'custom', path: ['entryIds'], message: 'Duplicate entry IDs are not allowed.' });
  }
  if ((value.action === 'add_category' || value.action === 'remove_category') && !value.categoryId) {
    context.addIssue({ code: 'custom', path: ['categoryId'], message: 'Category is required.' });
  }
  if (value.action === 'change_status' && !value.status) {
    context.addIssue({ code: 'custom', path: ['status'], message: 'Status is required.' });
  }
});

export async function bulkOrganizeLibraryEntriesAction(input: {
  entryIds: string[];
  action: BulkLibraryAction;
  categoryId?: string | null;
  status?: BookStatus | null;
}): Promise<BulkLibraryMutationResult> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, status: 'error', affectedCount: 0, error: 'authentication' };
  }

  const parsed = bulkLibraryMutationSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, status: 'error', affectedCount: 0, error: 'invalid_selection' };
  }

  const { data, error } = await supabase.rpc('bulk_organize_library_entries', {
    p_entry_ids: parsed.data.entryIds,
    p_action: parsed.data.action,
    p_category_id: parsed.data.categoryId ?? undefined,
    p_status: parsed.data.status ?? undefined,
  });

  if (error) {
    const safeError = error.message.includes('invalid_category')
      ? 'invalid_category'
      : error.message.includes('invalid_status')
        ? 'invalid_status'
        : error.message.includes('invalid_selection') || error.code === '42501'
          ? 'invalid_selection'
          : 'database';
    return { success: false, status: 'error', affectedCount: 0, error: safeError };
  }

  const payload = (data || {}) as { action?: BulkLibraryAction; affectedCount?: number };
  const affectedCount = Number(payload.affectedCount || 0);
  revalidatePath('/library');

  return {
    success: true,
    status: affectedCount > 0 ? 'success' : 'no_change',
    action: parsed.data.action,
    affectedCount,
  };
}

export async function updateEntryStatus(entryId: string, newStatus: BookStatus): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  const parsed = updateStatusSchema.safeParse({ entryId, status: newStatus });
  if (!parsed.success) return { success: false, error: 'Invalid input' };

  const { error } = await supabase
    .from('user_library_entries')
    .update({ status: parsed.data.status })
    .eq('id', parsed.data.entryId)
    .eq('user_id', user.id);

  if (error) return { success: false, error: error.message };

  revalidatePath('/library');
  return { success: true };
}

export async function setPreferredEditionAction(entryId: string, editionId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };
  if (!z.string().uuid().safeParse(entryId).success || !z.string().uuid().safeParse(editionId).success) {
    return { success: false, error: 'Invalid edition selection' };
  }

  const { data: entry, error: entryError } = await supabase
    .from('user_library_entries')
    .select('id, user_id, work_id')
    .eq('id', entryId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (entryError || !entry) return { success: false, error: 'Library entry not found' };

  const { data: edition, error: editionError } = await supabase
    .from('books')
    .select('id, work_id')
    .eq('id', editionId)
    .maybeSingle();
  if (editionError || !edition || edition.work_id !== entry.work_id) {
    return { success: false, error: 'Edition does not belong to this Work' };
  }

  const { error } = await supabase
    .from('user_library_entries')
    .update({ preferred_edition_id: editionId })
    .eq('id', entry.id)
    .eq('user_id', user.id);
  if (error) return { success: false, error: 'Preferred edition could not be updated' };

  revalidatePath('/library');
  revalidatePath('/library/health');
  revalidatePath(`/library/${entry.id}`);
  return { success: true };
}

const updateReadDateSchema = z.object({
  entryId: z.string().uuid(),
  readAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format'),
});

export async function updateEntryReadDate(entryId: string, readAt: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  const parsed = updateReadDateSchema.safeParse({ entryId, readAt });
  if (!parsed.success) return { success: false, error: 'Invalid date format' };

  const { error } = await supabase
    .from('user_library_entries')
    .update({ read_at: parsed.data.readAt })
    .eq('id', parsed.data.entryId)
    .eq('user_id', user.id);

  if (error) return { success: false, error: error.message };

  revalidatePath('/library');
  return { success: true };
}

const updateStartDateSchema = z.object({
  entryId: z.string().uuid(),
  startedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format'),
});

export async function updateEntryStartDate(entryId: string, startedAt: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  const parsed = updateStartDateSchema.safeParse({ entryId, startedAt });
  if (!parsed.success) return { success: false, error: 'Invalid date format' };

  const { error } = await supabase
    .from('user_library_entries')
    .update({ started_at: parsed.data.startedAt })
    .eq('id', parsed.data.entryId)
    .eq('user_id', user.id);

  if (error) return { success: false, error: error.message };

  revalidatePath('/library');
  return { success: true };
}

export async function removeLibraryEntry(entryId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  if (!z.string().uuid().safeParse(entryId).success) {
    return { success: false, error: 'Invalid entry ID' };
  }

  const { error } = await supabase
    .from('user_library_entries')
    .delete()
    .eq('id', entryId)
    .eq('user_id', user.id);

  if (error) return { success: false, error: error.message };

  revalidatePath('/library');
  return { success: true };
}

export async function bulkRemoveLibraryEntriesAction(entryIds: string[]): Promise<{ success: boolean; removedCount: number; error?: string }> {
  const result = await bulkOrganizeLibraryEntriesAction({ entryIds, action: 'delete' });
  return {
    success: result.success,
    removedCount: result.affectedCount,
    error: result.success
      ? undefined
      : result.error === 'authentication'
        ? 'Authentication required'
        : result.error,
  };
}

// ============================================================
// 6. ENRICHMENT & MAINTENANCE ACTIONS
// ============================================================
export type EnrichBookMetadataResult = {
  success: boolean;
  status: 'updated' | 'no_improvements' | 'unavailable' | 'error';
  changedFields: EnrichmentFieldName[];
  genresAdded: number;
  error?: string;
};

export async function enrichBookMetadataAction(
  entryId: string
): Promise<EnrichBookMetadataResult> {
  const emptyResult = {
    success: false,
    changedFields: [] as EnrichmentFieldName[],
    genresAdded: 0,
  };
  if (!z.string().uuid().safeParse(entryId).success) {
    return { ...emptyResult, status: 'error', error: 'Invalid library entry.' };
  }

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ...emptyResult, status: 'error', error: 'Authentication required.' };
  }

  const { data: entry, error: entryError } = await supabase
    .from('user_library_entries')
    .select(`
      id,
      user_id,
      work_id,
      book_id,
      preferred_edition_id,
      preferred_edition:books!user_library_entries_preferred_edition_id_fkey (
        id,
        work_id,
        title,
        subtitle,
        description,
        publisher,
        publication_year,
        language,
        primary_isbn,
        cover_url,
        cover_source,
        cover_storage_path
      )
    `)
    .eq('id', entryId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (entryError || !entry || !entry.preferred_edition) {
    return { ...emptyResult, status: 'error', error: 'Library entry not found.' };
  }

  const preferredEdition = entry.preferred_edition as unknown as {
    id: string;
    work_id: string;
    title: string;
    subtitle: string | null;
    description: string | null;
    publisher: string | null;
    publication_year: number | null;
    language: string | null;
    primary_isbn: string | null;
    cover_url: string | null;
    cover_source: string | null;
    cover_storage_path: string | null;
  };
  if (preferredEdition.work_id !== entry.work_id) {
    return { ...emptyResult, status: 'error', error: 'Canonical book identity could not be verified.' };
  }

  const { data: workAuthors, error: authorError } = await supabase
    .from('work_authors')
    .select('author_order, author:authors!inner(name)')
    .eq('work_id', entry.work_id)
    .order('author_order', { ascending: true });
  if (authorError) {
    return { ...emptyResult, status: 'error', error: 'Canonical book identity could not be verified.' };
  }
  const authors = (workAuthors || [])
    .map((row) => (row.author as unknown as { name?: string })?.name || '')
    .filter(Boolean);

  const context: MetadataEnrichmentContext = {
    entryId: entry.id,
    userId: user.id,
    workId: entry.work_id,
    bookId: preferredEdition.id,
    title: preferredEdition.title,
    authors,
    subtitle: preferredEdition.subtitle,
    description: preferredEdition.description,
    publisher: preferredEdition.publisher,
    publicationYear: preferredEdition.publication_year,
    language: preferredEdition.language,
    primaryIsbn: preferredEdition.primary_isbn,
    coverUrl: preferredEdition.cover_url,
    coverSource: preferredEdition.cover_source,
    coverStoragePath: preferredEdition.cover_storage_path,
  };

  const attempts = await collectMetadataEnrichmentEvidence(context);
  const plan = buildMetadataEnrichmentPlan(context, attempts);
  const admin = createAdminClient();
  let mirroredCoverStoragePath: string | null = null;

  if (plan.coverCandidate?.coverUrl && plan.fields.cover_url) {
    const mirror = await mirrorProviderCoverToStorage(
      admin,
      user.id,
      String(plan.fields.cover_url)
    );
    if (mirror.success && mirror.publicUrl && mirror.storagePath) {
      plan.fields.cover_url = mirror.publicUrl;
      mirroredCoverStoragePath = mirror.storagePath;
      const coverEvidence = plan.fieldEvidence.find((item) => item.fieldName === 'cover_url');
      if (coverEvidence) coverEvidence.canonicalValue = mirror.publicUrl;
    } else {
      delete plan.fields.cover_url;
      plan.fieldEvidence = plan.fieldEvidence.filter((item) => item.fieldName !== 'cover_url');
    }
  }

  if (Object.keys(plan.fields).length === 0 && plan.genres.length === 0) {
    const unavailable = areAllMetadataProvidersUnavailable(attempts);
    console.info('[MetadataEnrichment]', {
      entryId,
      workId: context.workId,
      bookId: context.bookId,
      result: unavailable ? 'providers_unavailable' : 'no_reliable_improvements',
      rejectedReasons: plan.rejectedReasons,
    });
    return {
      ...emptyResult,
      status: unavailable ? 'unavailable' : 'no_improvements',
    };
  }

  const rpcClient = admin as unknown as {
    rpc: (
      name: string,
      args: Record<string, unknown>
    ) => Promise<{ data: unknown; error: { message?: string } | null }>;
  };
  const { data, error } = await rpcClient.rpc('apply_library_metadata_enrichment', {
    p_user_id: user.id,
    p_entry_id: context.entryId,
    p_expected_book_id: context.bookId,
    p_expected_work_id: context.workId,
    p_subtitle: plan.fields.subtitle ?? null,
    p_description: plan.fields.description ?? null,
    p_publisher: plan.fields.publisher ?? null,
    p_publication_year: plan.fields.publication_year ?? null,
    p_language: plan.fields.language ?? null,
    p_cover_url: plan.fields.cover_url ?? null,
    p_cover_storage_path: mirroredCoverStoragePath,
    p_field_evidence: plan.fieldEvidence,
    p_genres: plan.genres.map((genre) => ({
      name: genre.name,
      normalizedName: genre.normalizedName,
      ...genre.evidence,
    })),
  });

  if (error) {
    if (mirroredCoverStoragePath) {
      await admin.storage.from('book-covers').remove([mirroredCoverStoragePath]);
    }
    console.warn('[MetadataEnrichment]', {
      entryId,
      workId: context.workId,
      bookId: context.bookId,
      result: 'persistence_failed',
    });
    return { ...emptyResult, status: 'error', error: 'Metadata could not be saved.' };
  }

  const persisted = (data || {}) as {
    changedFields?: EnrichmentFieldName[];
    genresAdded?: number;
  };
  const changedFields = Array.isArray(persisted.changedFields) ? persisted.changedFields : [];
  const genresAdded = Number(persisted.genresAdded || 0);
  if (mirroredCoverStoragePath && !changedFields.includes('cover_url')) {
    await admin.storage.from('book-covers').remove([mirroredCoverStoragePath]);
  }
  if (changedFields.length === 0 && genresAdded === 0) {
    return { ...emptyResult, status: 'no_improvements' };
  }

  console.info('[MetadataEnrichment]', {
    entryId,
    workId: context.workId,
    bookId: context.bookId,
    result: 'updated',
    changedFields,
    genresAdded,
  });
  revalidatePath('/library');
  revalidatePath('/library/health');
  revalidatePath(`/library/${entryId}`);
  return { success: true, status: 'updated', changedFields, genresAdded };
}

export async function repairExistingMissingCoversAction(): Promise<{ success: boolean; repairedCount: number; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, repairedCount: 0, error: 'Authentication required' };

  return { success: true, repairedCount: 0 };
}

export async function toggleBookShareAction(
  entryId: string,
  shareStatus: boolean
): Promise<{ success: boolean; shareToken?: string; error?: string }> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  const { data: entry, error: fetchErr } = await supabase
    .from('user_library_entries')
    .select('id, share_token, is_shared')
    .eq('id', entryId)
    .eq('user_id', user.id)
    .single();

  if (fetchErr || !entry) {
    return { success: false, error: 'Library entry not found' };
  }

  const { error: updateErr } = await supabase
    .from('user_library_entries')
    .update({ is_shared: shareStatus })
    .eq('id', entry.id)
    .eq('user_id', user.id);

  if (updateErr) {
    return { success: false, error: updateErr.message };
  }

  revalidatePath(`/library/${entryId}`);
  revalidatePath('/library');

  return {
    success: true,
    shareToken: entry.share_token,
  };
}
