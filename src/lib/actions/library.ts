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
  lookupBookByIsbn,
  searchBookCandidates,
  mirrorProviderCoverToStorage,
  resolveBarcodeEditionContext,
  identifyBookFromCover,
} from '@/lib/services/books/provider';
import { checkRateLimit } from '@/lib/services/rate-limit';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { reconcileSingleCoverEvidence } from '@/lib/services/books/normalization';
import { normalizeCoverUrl, isAllowedCoverUrl } from '@/lib/services/books/ssrf-guard';
import { validateCandidateCover } from '@/lib/services/bookshelf/cover-gate';
import type { BookCandidate, IdentifiedBookSelection, AddIdentifiedBookResult, BarcodeWorkFallbackResult, SingleCoverIdentityEvidence, SingleCoverVisualAnalysis } from '@/lib/services/books/types';

type BookStatus = Database['public']['Enums']['book_status'];

// ============================================================
// 1. ADD MANUAL BOOK VIA RPC
// ============================================================
const addBookSchema = z.object({
  title: z.string().trim().min(1, 'Book title is required'),
  authorName: z.string().trim().min(1, 'Author name is required'),
  status: z.enum(['read', 'reading', 'want_to_read', 'to_buy']).default('want_to_read'),
  publicationYear: z.coerce.number().int().min(1000).max(2100).nullable().optional(),
  coverStoragePath: z.string().nullable().optional(),
});

export type ManualBookActionResult =
  | {
      ok: true;
      entryId: string;
      bookId?: string;
    }
  | {
      ok: false;
      code:
        | 'VALIDATION_ERROR'
        | 'DUPLICATE'
        | 'COVER_UPLOAD_FAILED'
        | 'DATABASE_ERROR'
        | 'UNAUTHORIZED'
        | 'UNKNOWN';
      messageKey: string;
      fieldErrors?: Record<string, string>;
      existingEntryId?: string;
      referenceId?: string;
    };

export async function addBookToLibrary(formData: FormData): Promise<ManualBookActionResult> {
  const referenceId = crypto.randomUUID().slice(0, 8);

  try {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { ok: false, code: 'UNAUTHORIZED', messageKey: 'auth.generalAuthError', referenceId };
    }

    let coverUrl: string | null = null;
    const coverFile = formData.get('cover') as File | null;
    if (coverFile && coverFile.size > 0) {
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
      if (coverFile.type && !allowedTypes.includes(coverFile.type)) {
        return {
          ok: false,
          code: 'VALIDATION_ERROR',
          messageKey: 'addBook.unsupportedFormat',
          fieldErrors: { cover: 'Cover must be JPEG, PNG, or WebP.' },
          referenceId,
        };
      }
      if (coverFile.size > 10 * 1024 * 1024) {
        return {
          ok: false,
          code: 'VALIDATION_ERROR',
          messageKey: 'addBook.imageTooLarge',
          fieldErrors: { cover: 'Cover size must be under 10 MB.' },
          referenceId,
        };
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
        console.error(`[ManualAdd:${referenceId}] Cover upload error:`, uploadError.message);
        return { ok: false, code: 'COVER_UPLOAD_FAILED', messageKey: 'addBook.errorMessage', referenceId };
      }

      coverUrl = safeFilename;
    }

    const rawPubYear = formData.get('publicationYear');
    const parsedPubYear = rawPubYear && String(rawPubYear).trim() !== '' ? Number(rawPubYear) : null;

    const parsed = addBookSchema.safeParse({
      title: formData.get('title'),
      authorName: formData.get('authorName'),
      status: formData.get('status') || 'want_to_read',
      publicationYear: parsedPubYear,
      coverStoragePath: coverUrl,
    });

    if (!parsed.success) {
      if (coverUrl) {
        await supabase.storage.from('book-covers').remove([coverUrl]);
      }
      const issue = parsed.error.issues[0];
      const field = issue?.path[0] ? String(issue.path[0]) : 'title';
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        messageKey: issue?.message || 'addBook.errorMessage',
        fieldErrors: { [field]: issue?.message || 'Invalid input' },
        referenceId,
      };
    }

    const { title: rawTitle, authorName, status, publicationYear, coverStoragePath } = parsed.data;
    const title = normalizeBookTitle(rawTitle);

    let dbCoverUrl: string | null = null;
    if (coverStoragePath) {
      const { data: publicUrlData } = supabase.storage
        .from('book-covers')
        .getPublicUrl(coverStoragePath);
      dbCoverUrl = publicUrlData.publicUrl;
    }

    const rawIsbn = formData.get('isbn') || formData.get('primaryIsbn');
    const primaryIsbn = rawIsbn && String(rawIsbn).trim() !== '' ? String(rawIsbn).trim() : null;

    const candidatePayload = {
      title,
      authorName,
      status: status as BookStatus,
      publicationYear: publicationYear ?? undefined,
      coverUrl: dbCoverUrl ?? undefined,
      primaryIsbn: primaryIsbn ?? undefined,
      metadataSource: 'manual',
    };

    const { data: rpcRes, error: rpcErr } = await supabase.rpc('resolve_and_process_library_candidate', {
      p_candidate: candidatePayload,
    });

    if (rpcErr) {
      if (coverStoragePath) {
        await supabase.storage.from('book-covers').remove([coverStoragePath]);
      }
      return { ok: false, code: 'DATABASE_ERROR', messageKey: rpcErr.message, referenceId };
    }

    const resObj = rpcRes as Record<string, unknown>;
    if (resObj.alreadyInLibrary || resObj.outcome === 'already_in_library' || resObj.outcome === 'already_owned_edition') {
      return {
        ok: false,
        code: 'DUPLICATE',
        messageKey: 'duplicateModal.message',
        existingEntryId: String(resObj.entryId || ''),
        referenceId,
      };
    }

    const entryId = String(resObj.entryId || '');

    revalidatePath('/library');

    revalidatePath('/library');
    return { ok: true, entryId: entryId as string };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`[ManualAdd:${referenceId}] Unexpected Exception:`, errMsg);
    return {
      ok: false,
      code: 'UNKNOWN',
      messageKey: 'addBook.errorMessage',
      referenceId,
    };
  }
}

// ============================================================
// 2. UPDATE ENTRY STATUS
// ============================================================
const updateStatusSchema = z.object({
  entryId: z.string().uuid(),
  status: z.enum(['read', 'reading', 'want_to_read', 'to_buy']),
});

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

// ============================================================
// 3. UPDATE ENTRY READ DATE
// ============================================================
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

// ============================================================
// 4. REMOVE LIBRARY ENTRY
// ============================================================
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

// ============================================================
// 5. PHASE 4: LOOKUP BOOK BY ISBN
// ============================================================
export async function lookupIsbnAction(
  isbn: string
): Promise<{ success: boolean; candidates: BookCandidate[]; error?: string }> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, candidates: [], error: 'Authentication required' };
  }

  const rateCheck = checkRateLimit(user.id, 'isbn_lookup');
  if (!rateCheck.allowed) {
    const waitMins = Math.ceil((rateCheck.resetMs || 0) / 1000 / 60);
    return {
      success: false,
      candidates: [],
      error: `Rate limit exceeded. Please wait ${waitMins} minutes.`,
    };
  }

  try {
    const candidates = await lookupBookByIsbn(isbn);
    return { success: true, candidates };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to lookup ISBN.';
    return { success: false, candidates: [], error: msg };
  }
}

// ============================================================
// 6. PHASE 4: SEARCH BOOK CANDIDATES
// ============================================================
export async function searchBookCandidatesAction(
  query: string
): Promise<{ success: boolean; candidates: BookCandidate[]; error?: string }> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, candidates: [], error: 'Authentication required' };
  }

  const rateCheck = checkRateLimit(user.id, 'search');
  if (!rateCheck.allowed) {
    const waitMins = Math.ceil((rateCheck.resetMs || 0) / 1000 / 60);
    return {
      success: false,
      candidates: [],
      error: `Rate limit exceeded. Please wait ${waitMins} minutes.`,
    };
  }

  try {
    const candidates = await searchBookCandidates(query);
    return { success: true, candidates };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to search catalog.';
    return { success: false, candidates: [], error: msg };
  }
}

// ============================================================
// 6B. BARCODE & COVER SERVICE ACTIONS
// ============================================================
export async function resolveBarcodeEditionContextAction(
  scannedIsbn13: string,
  fallbackQuery?: { title?: string; author?: string }
): Promise<{ success: boolean; results: BarcodeWorkFallbackResult[]; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, results: [], error: 'Authentication required' };

  try {
    const results = await resolveBarcodeEditionContext(scannedIsbn13, fallbackQuery);
    return { success: true, results };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Barcode resolution failed.';
    return { success: false, results: [], error: msg };
  }
}

export async function identifyBookFromCoverAction(input: {
  ocrText?: string | null;
  title?: string | null;
  author?: string | null;
  ocrConfidence?: number;
}): Promise<{ success: boolean; candidates: BookCandidate[]; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, candidates: [], error: 'Authentication required' };

  try {
    const candidates = await identifyBookFromCover(input);
    return { success: true, candidates };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Cover identification failed.';
    return { success: false, candidates: [], error: msg };
  }
}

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
  error?: string;
}> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return {
      success: false,
      evidence: {
        visual: null,
        ocr: { rawText: '', lines: [], confidence: 0 },
        userCorrections: {},
        final: { title: null, author: 'Unknown Author', translator: null, confidence: 0 },
      },
      error: 'Authentication required',
    };
  }

  let visualAnalysis: SingleCoverVisualAnalysis | null = null;

  // Server-side image-analysis model execution
  if (input.base64Image) {
    try {
      const adminSupabase = createAdminClient();
      const { data: providerConfig } = await adminSupabase
        .from('user_provider_credentials')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .single();

      if (providerConfig && providerConfig.encrypted_key && providerConfig.iv && providerConfig.auth_tag) {
        const decryptedKey = decryptProviderSecret(
          providerConfig.encrypted_key,
          providerConfig.iv,
          providerConfig.auth_tag,
          providerConfig.key_version
        );
        const adapter = getProviderAdapter(providerConfig.provider_id as ProviderId);
        if (adapter && adapter.descriptor.acceptsImages) {
          // Instruct model to analyze visible cover text without manufacturing ISBN
          const imageBuffer = Buffer.from(input.base64Image.replace(/^data:image\/\w+;base64,/, ''), 'base64');
          const prompt = `Analyze this single front book cover photo. Identify only visible book cover text. Distinguish title, author, translator, publisher, series, and decorativeText. Return JSON object with keys: title, author, translator, publisher, visibleText (array of strings), confidence (0-100). Do NOT manufacture ISBN or edition metadata.`;

          if ('analyzeBookshelfPhoto' in adapter && typeof adapter.analyzeBookshelfPhoto === 'function') {
            const visionRes = await adapter.analyzeBookshelfPhoto({
              imageBuffer,
              apiKey: decryptedKey,
              promptOverride: prompt,
            });

            if (visionRes && visionRes.spines && visionRes.spines.length > 0) {
              const spine = visionRes.spines[0];
              visualAnalysis = {
                title: spine.proposedTitle || spine.title || null,
                author: spine.proposedAuthor || spine.author || null,
                translator: null,
                publisher: null,
                visibleText: spine.visibleText || [],
                confidence: spine.overallConfidence || 85,
              };
            }
          }
        }
      }
    } catch (err: unknown) {
      console.warn('[SingleCoverVisionAction] External vision model skipped or unavailable:', err);
    }
  }

  const evidence = reconcileSingleCoverEvidence({
    visual: visualAnalysis,
    ocr: input.ocrData || null,
    userCorrections: input.userCorrections || null,
  });

  return {
    success: true,
    evidence,
  };
}

// ============================================================
// 7. PHASE 4: ADD IDENTIFIED BOOK WITH COVER MIRRORING & RPC
// ============================================================
const selectionSchema = z.object({
  provider: z.enum(['google_books', 'open_library', 'internal_catalog', 'isbndb', 'manual']),
  providerId: z.string().optional(),
  selectedIsbn: z.string().nullable().optional(),
  status: z.enum(['read', 'reading', 'want_to_read', 'to_buy']).default('want_to_read'),
  userCapturedCoverPath: z.string().nullable().optional(),
  candidateCoverUrl: z.string().nullable().optional(),
  overrideTitle: z.string().nullable().optional(),
  overrideAuthor: z.string().nullable().optional(),
});

export async function addIdentifiedBookAction(
  selection: IdentifiedBookSelection
): Promise<AddIdentifiedBookResult> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: 'Authentication required' };
  }

  const parsed = selectionSchema.safeParse(selection);
  if (!parsed.success) {
    return { success: false, error: 'Invalid book selection parameters' };
  }

  const {
    provider,
    providerId,
    selectedIsbn,
    status,
    userCapturedCoverPath,
    candidateCoverUrl,
    overrideTitle,
    overrideAuthor,
  } = parsed.data;

  const validProvider = provider;

  let candidate: BookCandidate | undefined;
  if (selectedIsbn) {
    const isbns = await lookupBookByIsbn(selectedIsbn);
    candidate = isbns.find((c) => c.provider === validProvider && c.providerId === providerId) || (providerId ? undefined : isbns[0]);
  }

  if (!candidate && overrideTitle) {
    const searchRes = await searchBookCandidates(`${overrideTitle} ${overrideAuthor || ''}`);
    candidate = searchRes.find((c) => c.provider === validProvider && c.providerId === providerId) || (providerId ? undefined : searchRes[0]);
  }

  const isNewWork = !candidate;

  // Server-Side Evidence Guard: Validates evidence (visual quality & identity), not just URL existence.
  const coverEval = validateCandidateCover(
    candidate
      ? {
          title: candidate.title,
          subtitle: candidate.subtitle,
          authors: candidate.authors,
          description: candidate.description,
          publishedDate: candidate.publishedDate,
          isbn10: candidate.isbn10,
          isbn13: candidate.isbn13,
          editionKey: candidate.editionKey,
          publisher: candidate.publisher,
          publicationYear: candidate.publicationYear,
          language: candidate.language,
          provider: candidate.provider as 'google_books' | 'open_library' | 'internal_catalog' | 'isbndb' | 'manual',
          providerId: candidate.providerId,
          matchType: 'probable_edition',
          coverUrl: candidate.coverUrl,
          score: 90,
          sourceUrl: candidate.sourceUrl,
          confidence: candidate.confidence,
          matchReasons: candidate.matchReasons,
        }
      : null,
    userCapturedCoverPath || candidateCoverUrl || null,
    overrideTitle || candidate?.title,
    overrideAuthor || candidate?.authors?.[0]
  );

  const hasValidatedFrontCover = coverEval.isValid;

  // Strict Product Owner rule: A new work must never be created without a validated permanent front cover. No bypass allowed.
  if (isNewWork && !hasValidatedFrontCover) {
    return {
      success: false,
      error: 'VALIDATED_FRONT_COVER_REQUIRED',
    };
  }

  const finalCandidate: BookCandidate = candidate || {
    provider: validProvider,
    providerId: providerId || crypto.randomUUID(),
    title: overrideTitle || 'Untitled Book',
    subtitle: null,
    authors: overrideAuthor ? [overrideAuthor] : [],
    publisher: null,
    publicationYear: null,
    publishedDate: null,
    isbn10: null,
    isbn13: selectedIsbn || null,
    description: null,
    coverUrl: candidateCoverUrl || null,
    language: null,
    editionKey: null,
    sourceUrl: null,
    confidence: 'low',
    matchType: 'exact_isbn',
    matchReasons: ['User manually selected edition'],
  };

  const refId = `ingest_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

  // Derive canonical cover URL from revalidated candidate or client matching evidence
  let targetCoverUrl: string | null = null;
  if (finalCandidate.coverUrl) {
    targetCoverUrl = normalizeCoverUrl(finalCandidate.coverUrl);
  } else if (candidateCoverUrl) {
    const check = isAllowedCoverUrl(candidateCoverUrl);
    if (check.valid) {
      targetCoverUrl = normalizeCoverUrl(candidateCoverUrl);
    }
  }

  let finalStoragePath: string | null = userCapturedCoverPath || null;
  let finalPublicUrl: string | null = null;
  let newlyMirroredStoragePath: string | null = null;

  if (userCapturedCoverPath) {
    const { data: pData } = supabase.storage.from('book-covers').getPublicUrl(userCapturedCoverPath);
    finalPublicUrl = pData.publicUrl;
  } else if (targetCoverUrl) {
    const mirrored = await mirrorProviderCoverToStorage(supabase, user.id, targetCoverUrl);

    console.log(
      '[CoverIngestionDiagnostics]',
      JSON.stringify({
        refId,
        isbn: selectedIsbn || finalCandidate.isbn13,
        provider: validProvider,
        providerId,
        targetCoverUrl,
        mirrorSuccess: mirrored.success,
        failureCode: mirrored.failureCode,
        hostname: mirrored.hostname,
      })
    );

    if (mirrored.success && mirrored.storagePath && mirrored.publicUrl) {
      finalStoragePath = mirrored.storagePath;
      finalPublicUrl = mirrored.publicUrl;
      newlyMirroredStoragePath = mirrored.storagePath;
    } else {
      console.warn(
        `[AddIdentifiedBookAction] [${refId}] Cover mirroring failed for "${finalCandidate.title}" (${targetCoverUrl}): ${mirrored.failureReason}`
      );
      return {
        success: false,
        coverImportFailed: true,
        error: mirrored.safeMessage || 'Cover import failed',
      };
    }
  }

  const candidatePayload = {
    title: finalCandidate.title,
    authorName: finalCandidate.authors[0] || overrideAuthor || 'Unknown Author',
    coverUrl: finalPublicUrl ?? undefined,
    coverStoragePath: finalStoragePath ?? undefined,
    description: finalCandidate.description ?? undefined,
    externalSourceId: finalCandidate.providerId,
    isbn10: finalCandidate.isbn10 ?? undefined,
    isbn13: finalCandidate.isbn13 || (selectedIsbn && selectedIsbn.length === 13 ? selectedIsbn : undefined),
    language: finalCandidate.language ?? undefined,
    metadataSource: finalCandidate.provider,
    publicationYear: finalCandidate.publicationYear ?? undefined,
    publisher: finalCandidate.publisher ?? undefined,
    status: status as BookStatus,
  };

  const { data: rpcRes, error: rpcError } = await supabase.rpc('resolve_and_process_library_candidate', {
    p_candidate: candidatePayload,
  });

  if (rpcError) {
    console.error(`[AddIdentifiedBookAction] [${refId}] RPC error:`, rpcError.message);
    if (newlyMirroredStoragePath) {
      await supabase.storage.from('book-covers').remove([newlyMirroredStoragePath]);
    }
    return { success: false, error: rpcError.message || 'Failed to add book to library' };
  }

  const resObj = rpcRes as Record<string, unknown>;
  revalidatePath('/library');

  return {
    success: true,
    entryId: String(resObj.entryId || resObj.entry_id || ''),
    alreadyInLibrary: Boolean(resObj.alreadyInLibrary || resObj.already_in_library || resObj.outcome === 'already_in_library'),
  };
}

// ============================================================
// 8. PHASE 4 HARDENING: METADATA & COVER ENRICHMENT FOR EXISTING BOOKS
// ============================================================
export async function searchEnrichmentCandidatesAction(
  entryId: string
): Promise<{ success: boolean; candidates: BookCandidate[]; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, candidates: [], error: 'Authentication required' };

  // Fetch entry and book details
  const { data: entry, error: entryError } = await supabase
    .from('user_library_entries')
    .select(`
      id,
      book:books!user_library_entries_preferred_edition_id_fkey!inner (
        id,
        title,
        primary_isbn
      )
    `)
    .eq('id', entryId)
    .eq('user_id', user.id)
    .single();

  if (entryError || !entry) {
    return { success: false, candidates: [], error: 'Book entry not found' };
  }

  const bookData = entry.book as { id: string; title: string; primary_isbn: string | null };
  const title = bookData.title;
  const isbn = bookData.primary_isbn;

  let candidates: BookCandidate[] = [];

  if (isbn) {
    const isbnCandidates = await lookupBookByIsbn(isbn);
    candidates = [...isbnCandidates];
  }

  const searchCandidates = await searchBookCandidates(title);
  const combined = [...candidates, ...searchCandidates];

  const { rankAndDeduplicateCandidates } = await import('@/lib/services/books/normalization');
  const ranked = rankAndDeduplicateCandidates(combined);

  return { success: true, candidates: ranked };
}

export async function enrichBookMetadataAction(
  entryId: string,
  selectedCandidate?: BookCandidate | null,
  customCoverFile?: FormData | null
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  const { data: entry, error: entryError } = await supabase
    .from('user_library_entries')
    .select(`
      id,
      book:books!user_library_entries_preferred_edition_id_fkey!inner (
        id,
        title,
        subtitle,
        description,
        cover_url,
        cover_storage_path,
        publication_year,
        publisher,
        language,
        primary_isbn
      )
    `)
    .eq('id', entryId)
    .eq('user_id', user.id)
    .single();

  if (entryError || !entry) {
    return { success: false, error: 'Book entry not found' };
  }

  const currentBook = entry.book as Record<string, unknown>;
  const bookId = String(currentBook.id);

  let newCoverUrl: string | null = (currentBook.cover_url as string) || null;
  let newCoverStoragePath: string | null = (currentBook.cover_storage_path as string) || null;

  // 1. Handle manual custom cover upload if provided
  if (customCoverFile) {
    const file = customCoverFile.get('cover') as File | null;
    if (file && file.size > 0) {
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(file.type)) {
        return { success: false, error: 'Cover image must be JPEG, PNG, or WebP' };
      }
      if (file.size > 5 * 1024 * 1024) {
        return { success: false, error: 'Cover image must be under 5 MB' };
      }
      const ext = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp';
      const safePath = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('book-covers').upload(safePath, file, {
        contentType: file.type,
        upsert: false,
      });
      if (upErr) {
        return { success: false, error: 'Cover upload failed' };
      }
      const { data: pUrlData } = supabase.storage.from('book-covers').getPublicUrl(safePath);
      newCoverStoragePath = safePath;
      newCoverUrl = pUrlData.publicUrl;
    }
  }

  // 2. Handle provider cover mirroring if candidate provided and current book lacks cover
  if (!newCoverUrl && selectedCandidate?.coverUrl) {
    const mirrored = await mirrorProviderCoverToStorage(supabase, user.id, selectedCandidate.coverUrl);
    if (mirrored.success && mirrored.storagePath && mirrored.publicUrl) {
      newCoverStoragePath = mirrored.storagePath;
      newCoverUrl = mirrored.publicUrl;
    } else {
      console.warn(`[EnrichBookMetadata] Cover mirroring failed: ${mirrored.failureReason}`);
    }
  }

  // 3. Prepare non-destructive metadata updates (fill missing fields only)
  const updatePayload: {
    updated_at: string;
    cover_url?: string | null;
    cover_storage_path?: string | null;
    description?: string | null;
    publisher?: string | null;
    publication_year?: number | null;
    language?: string | null;
    primary_isbn?: string | null;
    title?: string;
  } = {
    updated_at: new Date().toISOString(),
  };

  if (newCoverUrl && !currentBook.cover_url) {
    updatePayload.cover_url = newCoverUrl;
    updatePayload.cover_storage_path = newCoverStoragePath;
  }
  if (!currentBook.description && selectedCandidate?.description) {
    updatePayload.description = selectedCandidate.description;
  }
  if (!currentBook.publisher && selectedCandidate?.publisher) {
    updatePayload.publisher = selectedCandidate.publisher;
  }
  if (!currentBook.publication_year && selectedCandidate?.publicationYear) {
    updatePayload.publication_year = selectedCandidate.publicationYear;
  }
  if (!currentBook.language && selectedCandidate?.language) {
    updatePayload.language = selectedCandidate.language;
  }
  if (!currentBook.primary_isbn && selectedCandidate?.isbn13) {
    updatePayload.primary_isbn = selectedCandidate.isbn13;
  }

  // Normalize existing title defensively
  if (currentBook.title) {
    updatePayload.title = normalizeBookTitle(String(currentBook.title));
  }

  const { error: updateError } = await (
    supabase.from('books').update as unknown as (
      payload: typeof updatePayload
    ) => { eq: (col: string, val: string) => Promise<{ error: { message: string } | null }> }
  )(updatePayload).eq('id', bookId);

  if (updateError) {
    console.error('[EnrichBookMetadata] Database update error:', updateError.message);
    return { success: false, error: updateError.message };
  }

  revalidatePath('/library');
  revalidatePath(`/library/${entryId}`);
  return { success: true };
}

// ============================================================
// 9. PHASE 4 HARDENING: AUTOMATIC COVER REPAIR FOR EXISTING RECORDS
// ============================================================
interface RepairEntry {
  id: string;
  book: {
    id: string;
    title: string;
    primary_isbn: string | null;
    cover_url: string | null;
    cover_storage_path: string | null;
    metadata_source: string;
  };
}

export async function repairExistingMissingCoversAction(): Promise<{
  success: boolean;
  scannedCount: number;
  repairedCount: number;
  failedCount: number;
}> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, scannedCount: 0, repairedCount: 0, failedCount: 0 };
  }

  // Fetch user's books missing cover URL or storage path
  const { data: entries, error } = await supabase
    .from('user_library_entries')
    .select(`
      id,
      book:books!inner (
        id,
        title,
        primary_isbn,
        cover_url,
        cover_storage_path,
        metadata_source
      )
    `)
    .eq('user_id', user.id);

  if (error || !entries) {
    return { success: false, scannedCount: 0, repairedCount: 0, failedCount: 0 };
  }

  let repairedCount = 0;
  let failedCount = 0;
  let scannedCount = 0;

  const typedEntries = entries as unknown as RepairEntry[];

  for (const entry of typedEntries) {
    const b = entry.book;
    if (!b.cover_url || !b.cover_storage_path) {
      scannedCount++;
      let candidates: BookCandidate[] = [];

      if (b.primary_isbn) {
        candidates = await lookupBookByIsbn(b.primary_isbn);
      }

      if (candidates.length === 0 && b.title) {
        candidates = await searchBookCandidates(b.title);
      }

      const candidateWithCover = candidates.find((c) => Boolean(c.coverUrl));
      if (candidateWithCover?.coverUrl) {
        const mirrored = await mirrorProviderCoverToStorage(supabase, user.id, candidateWithCover.coverUrl);
        if (mirrored.success && mirrored.storagePath && mirrored.publicUrl) {
          const { error: upErr } = await supabase
            .from('books')
            .update({
              cover_url: mirrored.publicUrl,
              cover_storage_path: mirrored.storagePath,
              updated_at: new Date().toISOString(),
            })
            .eq('id', b.id);

          if (!upErr) {
            repairedCount++;
          } else {
            failedCount++;
          }
        } else {
          failedCount++;
        }
      } else {
        failedCount++;
      }
    }
  }

  if (repairedCount > 0) {
    revalidatePath('/library');
  }

  return {
    success: true,
    scannedCount,
    repairedCount,
    failedCount,
  };
}

// ============================================================
// 10. BULK REMOVE USER LIBRARY ENTRIES SERVER ACTION
// ============================================================
const bulkRemoveSchema = z.array(z.string().uuid()).min(1).max(50);

export async function bulkRemoveLibraryEntriesAction(
  entryIds: string[]
): Promise<{ success: boolean; removedCount?: number; error?: string }> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: 'Authentication required' };
  }

  const parsed = bulkRemoveSchema.safeParse(entryIds);
  if (!parsed.success) {
    return { success: false, error: 'Invalid entry IDs array or maximum batch size exceeded' };
  }

  const uniqueIds = Array.from(new Set(parsed.data));

  // Perform atomic delete for user's library entries
  const { data, error } = await supabase
    .from('user_library_entries')
    .delete()
    .in('id', uniqueIds)
    .eq('user_id', user.id)
    .select('id');

  if (error) {
    console.error('[BulkRemoveLibraryEntriesAction] Delete error:', error.message);
    return { success: false, error: error.message };
  }

  const removedCount = data ? data.length : 0;
  revalidatePath('/library');

  return {
    success: true,
    removedCount,
  };
}
