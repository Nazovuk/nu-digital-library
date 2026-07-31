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
import { isSearchableBookText } from '@/lib/services/books/normalization';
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
  provider: z.string().default('manual'),
  providerId: z.string().optional(),
  matchType: z.string().default('manual'),
  candidateCoverUrl: z.string().nullable().optional(),
  userCapturedCoverPath: z.string().nullable().optional(),
  forceNoCover: z.boolean().default(false),
});

/**
 * Searches candidates for a single detected spine query.
 */
export async function findSpineCandidatesAction(
  title: string,
  author?: string,
  _isbn?: string | null
): Promise<{
  reviewStatus: SpineReviewStatus;
  candidates: BookshelfCandidate[];
  selectedCandidate: BookshelfCandidate | null;
  provenance: string;
}> {
  const query = `${title} ${author || ''}`.trim();
  if (!query || (!isSearchableBookText(title) && !isSearchableBookText(query))) {
    return {
      reviewStatus: 'unresolved',
      candidates: [],
      selectedCandidate: null,
      provenance: 'Noise or non-searchable text rejected before provider query',
    };
  }

  const rawCandidates = await searchBookCandidates(query);

  const candidates: BookshelfCandidate[] = rawCandidates.map((c) => ({
    ...c,
    score: (c as Record<string, unknown>).score ? Number((c as Record<string, unknown>).score) : 75,
  }));

  const top = candidates[0] || null;

  let reviewStatus: SpineReviewStatus = 'unresolved';
  if (top) {
    if (top.score >= 80) {
      reviewStatus = 'ready_to_add';
    } else if (top.score >= 50) {
      reviewStatus = 'needs_review';
    }
  }

  return {
    reviewStatus,
    candidates,
    selectedCandidate: top,
    provenance: top ? `Matched via ${top.provider}` : 'No provider candidate found',
  };
}

/**
 * Server action to execute batch addition of confirmed bookshelf books.
 */
export async function batchAddBookshelfBooksAction(
  books: ConfirmedBookshelfBook[]
): Promise<BatchAddResult> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, addedEntryIds: [], errors: ['Authentication required'] };
  }

  const addedEntryIds: string[] = [];
  const errors: string[] = [];

  for (let i = 0; i < books.length; i++) {
    const rawBook = books[i];
    const parsed = confirmedBookSchema.safeParse(rawBook);

    if (!parsed.success) {
      errors.push(`Book #${i + 1} validation failed: ${parsed.error.issues[0]?.message}`);
      continue;
    }

    const b = parsed.data;

    let finalCoverUrl: string | null = null;
    if (!b.forceNoCover) {
      finalCoverUrl = b.userCapturedCoverPath || b.candidateCoverUrl || null;
    }

    const { data: entryId, error: rpcErr } = await supabase.rpc('add_manual_book_to_library', {
      p_title: b.title,
      p_author_name: b.authorName,
      p_status: b.status as 'read' | 'reading' | 'want_to_read',
      p_publication_year: b.publicationYear ?? undefined,
      p_cover_url: finalCoverUrl || undefined,
    });

    if (rpcErr || !entryId) {
      errors.push(`Book #${i + 1} (${b.title}) save failed: ${rpcErr?.message || 'Unknown error'}`);
    } else {
      addedEntryIds.push(String(entryId));
    }
  }

  return {
    success: errors.length === 0,
    addedEntryIds,
    errors,
  };
}

/**
 * Server Action for Whole-Image Vision AI Analysis on a confirmed bookshelf row image.
 * Uses service-role admin client to resolve active BYOP credentials after authenticating user session.
 */
export async function analyzeBookshelfVisionAction(
  croppedImageDataUrl: string
): Promise<EnhanceSpinesResult> {
  const startTime = Date.now();

  // 1. Authenticate user session with standard cookie client
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, enhancedSpines: [], error: 'Authentication required' };
  }

  // 2. Instantiate admin service-role client for secret table lookup
  const adminSupabase = createAdminClient();

  // Check user scan preferences for preferred provider
  const { data: scanPrefs } = await adminSupabase
    .from('user_scan_preferences')
    .select('preferred_provider_id')
    .eq('user_id', user.id)
    .maybeSingle();

  // Build query for active provider credentials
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

  // Fallback to any active connected provider if preferred provider search yielded no result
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

  // Automatically persist model migration if Gemini adapter auto-migrated away from a 404 / retired model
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

  for (const spineEvidence of visionRes.spines) {
    const title = spineEvidence.proposedTitle || spineEvidence.title || '';
    const author = spineEvidence.proposedAuthor || spineEvidence.author || '';

    if (!title.trim()) continue;

    const rawCandidates = await searchBookCandidates(`${title} ${author}`);

    const verifiedCandidates: BookshelfCandidate[] = rawCandidates.map((c) => ({
      ...c,
      score: Math.min(95, Math.max(50, spineEvidence.overallConfidence)),
      matchType: 'probable_edition',
      matchReasons: ['Matched via Connected AI vision suggestion & external catalogue'],
    }));

    enhancedSpines.push({
      spineId: spineEvidence.spineId,
      proposedTitle: title,
      proposedAuthor: author,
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

/**
 * Backward-compatible alias for enhanceUnresolvedSpinesAction
 */
export async function enhanceUnresolvedSpinesAction(
  croppedImageDataUrl: string
): Promise<EnhanceSpinesResult> {
  return analyzeBookshelfVisionAction(croppedImageDataUrl);
}
