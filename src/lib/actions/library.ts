'use server';

import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { z } from 'zod';
import type { Database } from '@/types/database';
import { lookupBookByIsbn, searchBookCandidates, mirrorProviderCoverToStorage } from '@/lib/services/books/provider';
import { checkRateLimit } from '@/lib/services/rate-limit';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import type { BookCandidate, IdentifiedBookSelection, AddIdentifiedBookResult } from '@/lib/services/books/types';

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
      if (!allowedTypes.includes(coverFile.type)) {
        return {
          ok: false,
          code: 'VALIDATION_ERROR',
          messageKey: 'addBook.coverFormatHint',
          fieldErrors: { cover: 'Cover must be JPEG, PNG, or WebP.' },
          referenceId,
        };
      }
      if (coverFile.size > 5 * 1024 * 1024) {
        return {
          ok: false,
          code: 'VALIDATION_ERROR',
          messageKey: 'addBook.coverFormatHint',
          fieldErrors: { cover: 'Cover size must be under 5 MB.' },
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

    let entryId: string | null = null;
    let rpcError: { message: string } | null = null;

    if (primaryIsbn) {
      const { data: rpcRes, error } = await supabase.rpc('add_identified_book_to_library', {
        p_title: title,
        p_author_name: authorName,
        p_status: status as BookStatus,
        p_publication_year: publicationYear ? publicationYear : undefined,
        p_cover_url: dbCoverUrl ?? undefined,
        p_cover_storage_path: coverStoragePath ?? undefined,
        p_cover_source: coverStoragePath ? 'user_upload' : 'none',
        p_isbn_13: primaryIsbn,
        p_metadata_source: 'manual',
      });

      if (error) {
        rpcError = error;
      } else if (rpcRes && typeof rpcRes === 'object') {
        const resObj = rpcRes as Record<string, unknown>;
        if (resObj.alreadyInLibrary) {
          return {
            ok: false,
            code: 'DUPLICATE',
            messageKey: 'duplicateModal.message',
            existingEntryId: String(resObj.entryId || ''),
            referenceId,
          };
        }
        entryId = String(resObj.entryId || '');
      }
    } else {
      const { data: idData, error } = await supabase.rpc('add_manual_book_to_library', {
        p_title: title,
        p_author_name: authorName,
        p_status: status as BookStatus,
        p_publication_year: publicationYear ? publicationYear : undefined,
        p_cover_url: dbCoverUrl ?? undefined,
      });
      if (error) rpcError = error;
      else entryId = idData as string;
    }

    if (rpcError) {
      if (coverUrl) {
        await supabase.storage.from('book-covers').remove([coverUrl]);
      }
      console.error(`[ManualAdd:${referenceId}] RPC Error:`, rpcError.message);
      return {
        ok: false,
        code: 'DATABASE_ERROR',
        messageKey: 'addBook.errorMessage',
        referenceId,
      };
    }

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
  status: z.enum(['read', 'reading', 'want_to_read']),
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
// 7. PHASE 4: ADD IDENTIFIED BOOK WITH COVER MIRRORING & RPC
// ============================================================
const selectionSchema = z.object({
  provider: z.enum(['google_books', 'open_library', 'manual']),
  providerId: z.string().optional(),
  selectedIsbn: z.string().nullable().optional(),
  status: z.enum(['read', 'reading', 'want_to_read']).default('want_to_read'),
  userCapturedCoverPath: z.string().nullable().optional(),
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

  const { provider, providerId, selectedIsbn, status, userCapturedCoverPath, overrideTitle, overrideAuthor } =
    parsed.data;

  const validProvider = provider === 'open_library' ? 'open_library' : 'google_books';

  let candidate: BookCandidate | undefined;
  if (selectedIsbn) {
    const isbns = await lookupBookByIsbn(selectedIsbn);
    candidate = isbns.find((c) => c.provider === validProvider && c.providerId === providerId) || isbns[0];
  }

  if (!candidate && overrideTitle) {
    const searchRes = await searchBookCandidates(`${overrideTitle} ${overrideAuthor || ''}`);
    candidate = searchRes.find((c) => c.provider === validProvider && c.providerId === providerId) || searchRes[0];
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
    coverUrl: null,
    language: null,
    editionKey: null,
    sourceUrl: null,
    confidence: 'low',
    matchType: 'exact_isbn',
    matchReasons: ['User manually selected edition'],
  };

  let finalStoragePath: string | null = userCapturedCoverPath || null;
  let finalPublicUrl: string | null = null;

  if (userCapturedCoverPath) {
    const { data: pData } = supabase.storage.from('book-covers').getPublicUrl(userCapturedCoverPath);
    finalPublicUrl = pData.publicUrl;
  } else if (finalCandidate.coverUrl) {
    const mirrored = await mirrorProviderCoverToStorage(supabase, user.id, finalCandidate.coverUrl);
    if (mirrored) {
      finalStoragePath = mirrored.storagePath;
      finalPublicUrl = mirrored.publicUrl;
    }
  }

  const { data: rpcRes, error: rpcError } = await supabase.rpc('add_identified_book_to_library', {
    p_title: normalizeBookTitle(finalCandidate.title),
    p_author_name: finalCandidate.authors[0] || overrideAuthor || 'Unknown Author',
    p_cover_url: finalPublicUrl ?? undefined,
    p_cover_storage_path: finalStoragePath ?? undefined,
    p_cover_source: finalStoragePath ? (userCapturedCoverPath ? 'manual_upload' : 'provider_mirror') : 'none',
    p_description: finalCandidate.description ?? undefined,
    p_external_source_id: finalCandidate.providerId,
    p_isbn_10: finalCandidate.isbn10 ?? undefined,
    p_isbn_13: finalCandidate.isbn13 || (selectedIsbn && selectedIsbn.length === 13 ? selectedIsbn : undefined),
    p_language: finalCandidate.language ?? undefined,
    p_metadata_source: finalCandidate.provider,
    p_publication_year: finalCandidate.publicationYear ?? undefined,
    p_publisher: finalCandidate.publisher ?? undefined,
    p_status: status as BookStatus,
  });

  if (rpcError) {
    console.error('[AddIdentifiedBookAction] RPC error:', rpcError.message);
    return { success: false, error: rpcError.message || 'Failed to add book to library' };
  }

  const resObj = rpcRes as Record<string, unknown>;
  revalidatePath('/library');

  return {
    success: true,
    entryId: String(resObj.entry_id || ''),
    alreadyInLibrary: Boolean(resObj.already_in_library),
  };
}
