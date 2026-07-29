'use server';

/**
 * Bookshelf Scan Server Actions — NU Digital Library
 * Server actions for candidate search & batch book insertion.
 */

import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { lookupBookByIsbn, searchBookCandidates, mirrorProviderCoverToStorage } from '@/lib/services/books/provider';
import { scoreCandidate } from '@/lib/services/bookshelf/candidate-matching';
import type { BookCandidate } from '@/lib/services/books/types';
import type {
  ConfirmedBookshelfBook,
  BatchAddBookshelfResult,
  BookshelfCandidate,
  SpineReviewStatus,
} from '@/lib/services/bookshelf/types';
import { z } from 'zod';

import { isSearchableBookText } from '@/lib/services/books/normalization';
import { decryptProviderSecret } from '@/lib/security/encryption';
import { getProviderAdapter } from '@/lib/providers/registry';
import type { ProviderId } from '@/lib/providers/types';

export interface SpineMatchActionResult {
  candidates: BookshelfCandidate[];
  selectedCandidate: BookshelfCandidate | null;
  reviewStatus: SpineReviewStatus;
  provenance: string;
}

export interface EnhanceSpinesResult {
  success: boolean;
  enhancedSpines: Array<{
    spineId: string;
    proposedTitle: string;
    proposedAuthor: string;
    candidates: BookshelfCandidate[];
    provenance: string;
  }>;
  modelUsed?: string;
  error?: string;
}

/**
 * Searches and scores candidate matches for a single detected spine (Server Action).
 */
export async function findSpineCandidatesAction(
  detectedTitle: string,
  detectedAuthor: string,
  detectedIsbn?: string | null
): Promise<SpineMatchActionResult> {
  let candidates: BookCandidate[] = [];
  let provenance = 'Unresolved search';

  // 1. If ISBN was detected from spine OCR, attempt exact ISBN lookup first
  if (detectedIsbn) {
    candidates = await lookupBookByIsbn(detectedIsbn);
    if (candidates.length > 0) {
      provenance = `Matched via detected ISBN ${detectedIsbn} (${candidates[0].provider})`;
    }
  }

  // 2. Strict Query Quality Gate: Do not query metadata providers if OCR text is unsearchable
  const isSearchable = isSearchableBookText(detectedTitle);

  if (candidates.length === 0) {
    if (!isSearchable && !detectedIsbn) {
      return {
        candidates: [],
        selectedCandidate: null,
        reviewStatus: 'unresolved',
        provenance: 'No reliable spine text detected',
      };
    }

    const query = `${detectedTitle} ${detectedAuthor}`.trim();
    candidates = await searchBookCandidates(query);
    if (candidates.length > 0) {
      provenance = `Searched providers for "${query}"`;
    }
  }

  if (candidates.length === 0) {
    return {
      candidates: [],
      selectedCandidate: null,
      reviewStatus: 'unresolved',
      provenance: 'No trustworthy metadata match found across providers',
    };
  }

  // Score and rank candidates
  const scoredCandidates: BookshelfCandidate[] = candidates
    .map((cand) => ({
      ...cand,
      score: scoreCandidate(detectedTitle, detectedAuthor, cand),
    }))
    .filter((cand) => cand.score >= 60 || cand.matchType === 'exact_isbn');

  scoredCandidates.sort((a, b) => b.score - a.score);

  if (scoredCandidates.length === 0) {
    return {
      candidates: [],
      selectedCandidate: null,
      reviewStatus: 'unresolved',
      provenance: 'No trustworthy metadata match found across providers',
    };
  }

  const best = scoredCandidates[0];
  let reviewStatus: SpineReviewStatus = 'needs_review';

  if (best.provider === 'internal_catalog' && best.score >= 75) {
    reviewStatus = 'ready_to_add';
    provenance = `Matched via Internal Catalogue ("${best.title}")`;
  } else if (best.matchType === 'exact_isbn' && best.score >= 70) {
    reviewStatus = 'ready_to_add';
    provenance = `Matched via exact ISBN ${best.isbn13 || ''}`;
  } else if (best.score >= 80) {
    reviewStatus = 'ready_to_add';
    provenance = `Matched via ${best.provider} (${best.score}% confidence)`;
  } else if (scoredCandidates.length >= 2 && Math.abs(scoredCandidates[0].score - scoredCandidates[1].score) < 15) {
    reviewStatus = 'multiple_matches';
    provenance = `Multiple candidate matches found (${scoredCandidates.length} candidates)`;
  } else {
    reviewStatus = 'needs_review';
    provenance = `Possible candidate match found (${best.score}% confidence)`;
  }

  return {
    candidates: scoredCandidates,
    selectedCandidate: reviewStatus === 'ready_to_add' ? best : null,
    reviewStatus,
    provenance,
  };
}

const confirmedBookSchema = z.object({
  spineId: z.string(),
  title: z.string().trim().min(1, 'Book title is required'),
  authorName: z.string().trim().min(1, 'Author name is required'),
  isbn: z.string().nullable().optional(),
  publisher: z.string().nullable().optional(),
  publicationYear: z.number().nullable().optional(),
  language: z.string().nullable().optional(),
  status: z.enum(['read', 'reading', 'want_to_read', 'to_buy']),
  provider: z.enum(['internal', 'internal_catalog', 'google_books', 'open_library', 'isbndb', 'manual']),
  providerId: z.string().optional(),
  candidateCoverUrl: z.string().nullable().optional(),
  userCapturedCoverPath: z.string().nullable().optional(),
  forceNoCover: z.boolean().optional(),
});

export async function batchAddBookshelfBooksAction(
  confirmedBooks: ConfirmedBookshelfBook[]
): Promise<BatchAddBookshelfResult> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      totalAdded: 0,
      totalDuplicatesSkipped: 0,
      addedEntryIds: [],
      failedSpineIds: confirmedBooks.map((b) => b.spineId),
      errors: ['Authentication required'],
    };
  }

  if (!Array.isArray(confirmedBooks) || confirmedBooks.length === 0) {
    return {
      success: true,
      totalAdded: 0,
      totalDuplicatesSkipped: 0,
      addedEntryIds: [],
      failedSpineIds: [],
      errors: [],
    };
  }

  let totalAdded = 0;
  let totalDuplicatesSkipped = 0;
  const addedEntryIds: string[] = [];
  const failedSpineIds: string[] = [];
  const errors: string[] = [];

  for (const rawBook of confirmedBooks) {
    const parsed = confirmedBookSchema.safeParse(rawBook);
    if (!parsed.success) {
      failedSpineIds.push(rawBook.spineId);
      errors.push(`Validation error on spine "${rawBook.title}": ${parsed.error.issues[0]?.message || 'Invalid book format'}`);
      continue;
    }

    const book = parsed.data;

    try {
      // 1. Cover Image Handling
      let finalCoverUrl: string | null = null;

      if (book.userCapturedCoverPath) {
        // User supplied custom front cover photo
        const { data: publicUrlData } = supabase.storage
          .from('book-covers')
          .getPublicUrl(book.userCapturedCoverPath);
        finalCoverUrl = publicUrlData.publicUrl;
      } else if (book.candidateCoverUrl && !book.forceNoCover) {
        // External provider cover: mirror to Supabase storage
        const mirrored = await mirrorProviderCoverToStorage(supabase, user.id, book.candidateCoverUrl);
        if (mirrored.success && mirrored.publicUrl) {
          finalCoverUrl = mirrored.publicUrl;
        }
      }

      // 2. Database Ingestion via Atomic RPC
      const primaryIsbn = book.isbn || null;

      if (book.provider === 'manual' || !book.providerId) {
        // Call manual book RPC
        const { data: entryId, error: rpcError } = await supabase.rpc('add_manual_book_to_library', {
          p_title: book.title,
          p_author_name: book.authorName,
          p_status: book.status,
          p_publication_year: book.publicationYear ?? undefined,
          p_cover_url: finalCoverUrl ?? undefined,
          p_isbn_13: primaryIsbn ?? undefined,
          p_publisher: book.publisher || undefined,
        });

        if (rpcError) {
          if (rpcError.message?.includes('already in your library')) {
            totalDuplicatesSkipped++;
          } else {
            failedSpineIds.push(book.spineId);
            errors.push(`Failed to add "${book.title}": ${rpcError.message}`);
          }
          continue;
        }

        if (entryId) {
          totalAdded++;
          addedEntryIds.push(entryId as string);
        }
      } else {
        // Call identified book RPC
        const { data: rpcRes, error: rpcError } = await supabase.rpc('add_identified_book_to_library', {
          p_title: book.title,
          p_author_name: book.authorName,
          p_status: book.status,
          p_isbn_13: primaryIsbn ?? undefined,
          p_publisher: book.publisher || undefined,
          p_publication_year: book.publicationYear ?? undefined,
          p_cover_url: finalCoverUrl ?? undefined,
          p_language: book.language || undefined,
          p_external_source: book.provider,
          p_external_source_id: book.providerId,
          p_metadata_source: book.provider,
        });

        if (rpcError) {
          if (rpcError.message?.includes('already in your library')) {
            totalDuplicatesSkipped++;
          } else {
            failedSpineIds.push(book.spineId);
            errors.push(`Failed to add "${book.title}": ${rpcError.message}`);
          }
          continue;
        }

        const entryId = typeof rpcRes === 'object' && rpcRes && 'user_library_entry_id' in (rpcRes as Record<string, unknown>)
          ? (rpcRes as Record<string, unknown>).user_library_entry_id
          : (typeof rpcRes === 'string' ? rpcRes : null);

        if (typeof rpcRes === 'object' && rpcRes && (rpcRes as Record<string, unknown>).already_in_library) {
          totalDuplicatesSkipped++;
        } else if (entryId) {
          totalAdded++;
          addedEntryIds.push(String(entryId));
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      failedSpineIds.push(book.spineId);
      errors.push(`Exception adding "${book.title}": ${msg}`);
    }
  }

  revalidatePath('/library');

  return {
    success: failedSpineIds.length === 0,
    totalAdded,
    totalDuplicatesSkipped,
    addedEntryIds,
    failedSpineIds,
    errors,
  };
}

/**
 * Enhances unresolved/low-confidence spines using a user-connected AI vision provider (Server Action).
 * Enforces Edition Safety: Vision model predictions are labeled 'connected_ai_suggestion'.
 * Hallucinated ISBNs or edition fields are discarded unless corroborated by OCR/catalogs.
 */
export async function enhanceUnresolvedSpinesAction(
  unresolvedSpines: Array<{ id: string; ocrTitle?: string; ocrAuthor?: string }>,
  croppedImageDataUrl?: string
): Promise<EnhanceSpinesResult> {
  const startTime = Date.now();
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, enhancedSpines: [], error: 'Authentication required' };
  }

  // 1. Fetch user scan preferences & connected provider credentials
  const { data: creds } = await supabase
    .from('user_provider_credentials')
    .select('provider_id, encrypted_key, iv, auth_tag, key_version, endpoint_url, preferred_model, is_active')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();

  if (!creds || !creds.encrypted_key) {
    return {
      success: false,
      enhancedSpines: [],
      error: 'No active AI provider connected. Connect your API key in Profile → AI & Data Providers.',
    };
  }

  const providerId = creds.provider_id as ProviderId;
  const adapter = getProviderAdapter(providerId);

  if (!adapter || !adapter.analyzeBookshelfVision) {
    return {
      success: false,
      enhancedSpines: [],
      error: `Connected provider ${providerId} does not support vision bookshelf analysis.`,
    };
  }

  // 2. Decrypt secret server-side
  let apiKey = '';
  try {
    if (creds.encrypted_key && creds.iv && creds.auth_tag) {
      apiKey = decryptProviderSecret(creds.encrypted_key, creds.iv, creds.auth_tag, creds.key_version);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, enhancedSpines: [], error: `Failed to decrypt key: ${msg}` };
  }

  // Cap max unresolved spines per AI request (max 6)
  const cappedSpines = unresolvedSpines.slice(0, 6);

  // 3. Create image buffer or synthetic blob
  let imageBlob: Blob;
  if (croppedImageDataUrl && croppedImageDataUrl.startsWith('data:image')) {
    const base64Data = croppedImageDataUrl.split(',')[1];
    const buffer = Buffer.from(base64Data, 'base64');
    imageBlob = new Blob([buffer], { type: 'image/jpeg' });
  } else {
    // Dummy 1x1 image blob if visual crop unavailable
    imageBlob = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' });
  }

  // 4. Call provider adapter
  const visionRes = await adapter.analyzeBookshelfVision(imageBlob, apiKey, {
    endpointUrl: creds.endpoint_url || undefined,
    modelId: creds.preferred_model || adapter.descriptor.defaultModel,
    unresolvedSpines: cappedSpines,
  });

  const latencyMs = Date.now() - startTime;

  // Log non-sensitive operational usage audit
  await supabase.from('user_provider_usage_logs').insert({
    user_id: user.id,
    provider_id: providerId,
    model: creds.preferred_model || adapter.descriptor.defaultModel,
    capability: 'vision.bookshelf',
    request_count: 1,
    latency_ms: latencyMs,
    success: visionRes.success,
    error_category: visionRes.error ? 'api_error' : null,
    image_count: 1,
    tokens_used: visionRes.tokensUsed || 0,
    suggestions_count: visionRes.spines.length,
    accepted_count: 0,
    rejected_count: 0,
  });

  if (!visionRes.success) {
    return {
      success: false,
      enhancedSpines: [],
      modelUsed: creds.preferred_model || adapter.descriptor.defaultModel,
      error: visionRes.error || 'Vision analysis failed.',
    };
  }

  // 5. Cross-check candidates & apply Edition Safety
  const enhancedSpines: EnhanceSpinesResult['enhancedSpines'] = [];

  for (const spineEvidence of visionRes.spines) {
    const title = spineEvidence.proposedTitle;
    const author = spineEvidence.proposedAuthor;

    if (!title.trim()) continue;

    // Search catalog with proposed title/author
    const candidates = await searchBookCandidates(`${title} ${author}`);

    // Edition Safety Rule: Force candidates from AI to be marked as connected_ai_suggestion
    // and strip hallucinated edition-specific ISBNs unless matched by catalog/OCR
    const aiCandidates: BookshelfCandidate[] = candidates.map((c) => ({
      ...c,
      matchType: 'probable_edition',
      score: Math.min(85, Math.max(50, spineEvidence.overallConfidence)),
      matchReasons: ['Matched via Connected AI vision suggestion'],
    }));

    enhancedSpines.push({
      spineId: spineEvidence.spineId,
      proposedTitle: title,
      proposedAuthor: author,
      candidates: aiCandidates,
      provenance: `Connected AI suggestion (${creds.preferred_model || providerId})`,
    });
  }

  return {
    success: true,
    enhancedSpines,
    modelUsed: creds.preferred_model || adapter.descriptor.defaultModel,
  };
}
