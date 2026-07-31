'use server';

/**
 * Server Actions for Bookshelf Scan — NU Digital Library
 * Handles batch creation, provider candidate matching, and BYOP vision enhancement.
 * Uses service-role admin client for secure provider credential lookups.
 */

import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getProviderAdapter } from '@/lib/providers/registry';
import { decryptProviderSecret } from '@/lib/security/encryption';
import { searchBookCandidates } from '@/lib/services/books/provider';
import type {
  ConfirmedBookshelfBook,
  BookshelfCandidate,
  SpineReviewStatus,
} from '@/lib/services/bookshelf/types';
import type { ProviderId, VisionSpineEvidence } from '@/lib/providers/types';
import { z } from 'zod';

export interface BatchAddResult {
  success: boolean;
  addedEntryIds: string[];
  errors: string[];
}

export interface EnhanceSpinesResult {
  success: boolean;
  rawSpines?: VisionSpineEvidence[];
  enhancedSpines: Array<{
    spineId: string;
    proposedTitle: string;
    proposedAuthor: string;
    confidence: number;
    boundingBox?: { x: number; y: number; width: number; height: number } | null;
    candidates: BookshelfCandidate[];
    provenance: string;
  }>;
  modelUsed?: string;
  error?: string;
  errorCategory?: string;
}

const confirmedBookSchema = z.object({
  spineId: z.string(),
  title: z.string().trim().min(1, 'Title is required'),
  authorName: z.string().trim().min(1, 'Author name is required'),
  isbn: z.string().nullable().optional(),
  publisher: z.string().nullable().optional(),
  publicationYear: z.number().nullable().optional(),
  language: z.string().nullable().optional(),
  status: z.enum(['read', 'reading', 'want_to_read']).default('want_to_read'),
  provider: z.string().optional().default('manual'),
  providerId: z.string().nullable().optional(),
  matchType: z.string().optional().default('manual'),
  candidateCoverUrl: z.string().nullable().optional(),
  userCapturedCoverPath: z.string().nullable().optional(),
  forceNoCover: z.boolean().optional().default(false),
});

export async function findSpineCandidatesAction(
  title: string,
  author?: string,
  isbn?: string | null
): Promise<{
  reviewStatus: SpineReviewStatus;
  candidates: BookshelfCandidate[];
  selectedCandidate: BookshelfCandidate | null;
  provenance: string;
}> {
  try {
    const query = isbn || `${title} ${author || ''}`.trim();
    const rawCandidates = await searchBookCandidates(query);
    if (!rawCandidates || rawCandidates.length === 0) {
      return {
        reviewStatus: 'unresolved',
        candidates: [],
        selectedCandidate: null,
        provenance: 'No catalog candidate match found',
      };
    }
    const candidates: BookshelfCandidate[] = rawCandidates.map((c) => ({
      ...c,
      score: 80,
    }));
    const topCand = candidates[0];
    const reviewStatus = topCand.score >= 75 ? 'ready_to_add' : 'needs_review';
    return {
      reviewStatus,
      candidates,
      selectedCandidate: topCand,
      provenance: `External Catalogue Match (${topCand.provider})`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      reviewStatus: 'unresolved',
      candidates: [],
      selectedCandidate: null,
      provenance: `Search failed: ${msg}`,
    };
  }
}

export async function batchAddBookshelfBooksAction(
  confirmedBooks: ConfirmedBookshelfBook[]
): Promise<BatchAddResult> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, addedEntryIds: [], errors: ['Authentication required'] };
  }

  if (!confirmedBooks || confirmedBooks.length === 0) {
    return { success: false, addedEntryIds: [], errors: ['No books selected for batch import.'] };
  }

  const addedEntryIds: string[] = [];
  const errors: string[] = [];

  for (let i = 0; i < confirmedBooks.length; i++) {
    const book = confirmedBooks[i];
    const parsed = confirmedBookSchema.safeParse(book);

    if (!parsed.success) {
      errors.push(`Book #${i + 1}: ${parsed.error.issues[0]?.message || 'Invalid book details'}`);
      continue;
    }

    const {
      title,
      authorName,
      status,
      publicationYear,
      candidateCoverUrl,
    } = parsed.data;

    const { data: entryId, error: rpcError } = await supabase.rpc('add_manual_book_to_library', {
      p_title: title,
      p_author_name: authorName,
      p_status: status,
      p_publication_year: publicationYear ?? undefined,
      p_cover_url: candidateCoverUrl ?? undefined,
    });

    if (rpcError) {
      errors.push(`"${title}": ${rpcError.message}`);
    } else if (entryId) {
      addedEntryIds.push(entryId as string);
    }
  }

  return {
    success: addedEntryIds.length > 0,
    addedEntryIds,
    errors,
  };
}

export async function analyzeBookshelfVisionAction(
  croppedImageDataUrl: string
): Promise<EnhanceSpinesResult> {
  const startTime = Date.now();
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      enhancedSpines: [],
      error: 'Authentication required',
    };
  }

  const adminSupabase = createAdminClient();

  const { data: scanPrefs } = await adminSupabase
    .from('user_scan_preferences')
    .select('preferred_provider_id')
    .eq('user_id', user.id)
    .maybeSingle();

  let credsQuery = adminSupabase
    .from('user_provider_credentials')
    .select('provider_id, encrypted_key, iv, auth_tag, key_version, endpoint_url, preferred_model, is_active')
    .eq('user_id', user.id)
    .eq('is_active', true);

  if (scanPrefs?.preferred_provider_id) {
    credsQuery = credsQuery.eq('provider_id', scanPrefs.preferred_provider_id);
  }

  const { data: credsList, error: credsErr } = await credsQuery;

  if (credsErr) {
    console.error('[VisionAI Resolution Error]', credsErr.message);
  }

  let creds = credsList && credsList.length > 0 ? credsList[0] : null;

  if (!creds && scanPrefs?.preferred_provider_id) {
    const { data: fallbackList } = await adminSupabase
      .from('user_provider_credentials')
      .select('provider_id, encrypted_key, iv, auth_tag, key_version, endpoint_url, preferred_model, is_active')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .limit(1);

    if (fallbackList && fallbackList.length > 0) {
      creds = fallbackList[0];
    }
  }

  if (!creds || !creds.encrypted_key) {
    return {
      success: false,
      enhancedSpines: [],
      error: 'No active AI provider connected. Connect your API key in Profile → AI & Data Providers.',
      errorCategory: 'no_provider',
    };
  }

  const providerId = creds.provider_id as ProviderId;
  const adapter = getProviderAdapter(providerId);

  if (!adapter || !adapter.analyzeBookshelfVision) {
    return {
      success: false,
      enhancedSpines: [],
      error: `Connected provider ${providerId} does not support vision bookshelf analysis.`,
      errorCategory: 'unsupported_capability',
    };
  }

  let apiKey = '';
  try {
    if (creds.encrypted_key && creds.iv && creds.auth_tag) {
      apiKey = decryptProviderSecret(creds.encrypted_key, creds.iv, creds.auth_tag, creds.key_version);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, enhancedSpines: [], error: `Failed to decrypt key: ${msg}`, errorCategory: 'auth_error' };
  }

  let imageBlob: Blob;
  if (croppedImageDataUrl && croppedImageDataUrl.startsWith('data:image')) {
    const base64Data = croppedImageDataUrl.split(',')[1];
    const buffer = Buffer.from(base64Data, 'base64');
    imageBlob = new Blob([buffer], { type: 'image/jpeg' });
  } else {
    imageBlob = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' });
  }

  const visionRes = await adapter.analyzeBookshelfVision(imageBlob, apiKey, {
    endpointUrl: creds.endpoint_url || undefined,
    modelId: creds.preferred_model || adapter.descriptor.defaultModel,
  });

  if (visionRes.modelUsed && visionRes.modelUsed !== creds.preferred_model) {
    console.log(`[Model Migration] Persisting updated model ${visionRes.modelUsed} to user_provider_credentials`);
    await adminSupabase
      .from('user_provider_credentials')
      .update({ preferred_model: visionRes.modelUsed })
      .eq('user_id', user.id)
      .eq('provider_id', providerId);
  }

  const latencyMs = Date.now() - startTime;

  await adminSupabase.from('user_provider_usage_logs').insert({
    user_id: user.id,
    provider_id: providerId,
    model: creds.preferred_model || adapter.descriptor.defaultModel,
    capability: 'vision.bookshelf',
    request_count: 1,
    latency_ms: latencyMs,
    success: visionRes.success,
    error_category: visionRes.error ? visionRes.errorCategory || 'api_error' : null,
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
      errorCategory: visionRes.errorCategory || 'api_error',
    };
  }

  const enhancedSpines: EnhanceSpinesResult['enhancedSpines'] = [];

  for (let i = 0; i < visionRes.spines.length; i++) {
    const spineEvidence = visionRes.spines[i];
    const title = (spineEvidence.proposedTitle || spineEvidence.title || '').trim();
    const author = (spineEvidence.proposedAuthor || spineEvidence.author || '').trim();

    if (!title && !author) continue;

    let verifiedCandidates: BookshelfCandidate[] = [];
    try {
      const rawCandidates = await searchBookCandidates(`${title} ${author}`.trim());
      verifiedCandidates = rawCandidates.map((c) => ({
        ...c,
        score: Math.min(95, Math.max(50, spineEvidence.overallConfidence)),
        matchType: 'probable_edition',
        matchReasons: ['Matched via Connected AI vision suggestion & external catalogue'],
      }));
    } catch {
      // External catalog failure must never drop AI suggestion
      verifiedCandidates = [];
    }

    enhancedSpines.push({
      spineId: spineEvidence.spineId || `spine-ai-${i + 1}`,
      proposedTitle: title || 'Untitled Book',
      proposedAuthor: author || 'Unknown Author',
      confidence: spineEvidence.overallConfidence || 80,
      boundingBox: spineEvidence.boundingBox || null,
      candidates: verifiedCandidates,
      provenance: `Connected AI suggestion (${creds.preferred_model || providerId})`,
    });
  }

  return {
    success: true,
    rawSpines: visionRes.spines,
    enhancedSpines,
    modelUsed: creds.preferred_model || adapter.descriptor.defaultModel,
  };
}

export async function enhanceUnresolvedSpinesAction(
  croppedImageDataUrl: string
): Promise<EnhanceSpinesResult> {
  return analyzeBookshelfVisionAction(croppedImageDataUrl);
}
