'use server';

/**
 * Server Actions for Bookshelf Scan — NU Digital Library
 * Handles batch creation, provider candidate matching, and BYOP vision enhancement.
 * Uses service-role admin client for secure provider credential lookups.
 */

import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getProviderAdapter } from '@/lib/providers/registry';
import { decryptProviderSecret } from '@/lib/security/encryption';
import { searchBookCandidates } from '@/lib/services/books/provider';
import { isSearchableBookText } from '@/lib/services/books/normalization';
import { isValidLibraryCoverUrl } from '@/lib/services/bookshelf/cover-gate';
import type {
  ConfirmedBookshelfBook,
  BookshelfCandidate,
  SpineReviewStatus,
} from '@/lib/services/bookshelf/types';
import type { ProviderId, VisionDiagnostics, VisionSpineEvidence } from '@/lib/providers/types';
import { z } from 'zod';
import crypto from 'crypto';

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
  diagnostics?: VisionDiagnostics;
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
  status: z.enum(['read', 'reading', 'want_to_read', 'to_buy']).default('want_to_read'),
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
    if (!isbn && !isSearchableBookText(title) && !isSearchableBookText(author || '')) {
      return {
        reviewStatus: 'unresolved',
        candidates: [],
        selectedCandidate: null,
        provenance: 'Input text is unsearchable noise',
      };
    }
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

export interface ItemBatchOutcome {
  spineId: string;
  title: string;
  outcome:
    | 'added_new_work'
    | 'already_in_library'
    | 'linked_new_edition'
    | 'already_owned_edition'
    | 'rejected_missing_cover'
    | 'failed';
  entryId?: string;
  workId?: string;
  editionId?: string;
  error?: string;
}

export interface BatchAddResult {
  success: boolean;
  totalProcessed: number;
  addedEntryIds: string[];
  itemOutcomes: ItemBatchOutcome[];
  errors: string[];
}

export async function batchAddBookshelfBooksAction(
  confirmedBooks: ConfirmedBookshelfBook[]
): Promise<BatchAddResult> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, totalProcessed: 0, addedEntryIds: [], itemOutcomes: [], errors: ['Authentication required'] };
  }

  if (!confirmedBooks || confirmedBooks.length === 0) {
    return { success: false, totalProcessed: 0, addedEntryIds: [], itemOutcomes: [], errors: ['No books selected for batch import.'] };
  }

  const addedEntryIds: string[] = [];
  const errors: string[] = [];
  const itemOutcomes: ItemBatchOutcome[] = [];

  for (let i = 0; i < confirmedBooks.length; i++) {
    const book = confirmedBooks[i];
    const parsed = confirmedBookSchema.safeParse(book);

    if (!parsed.success) {
      const errMsg = `Book #${i + 1}: ${parsed.error.issues[0]?.message || 'Invalid book details'}`;
      errors.push(errMsg);
      itemOutcomes.push({
        spineId: book.spineId || `spine-${i + 1}`,
        title: book.title || 'Unknown Title',
        outcome: 'failed',
        error: errMsg,
      });
      continue;
    }

    const {
      spineId,
      title,
      authorName,
      status,
      publicationYear,
      isbn,
      publisher,
      language,
      provider,
      providerId,
      candidateCoverUrl,
      userCapturedCoverPath,
    } = parsed.data;

    // Resolve persistent cover URL (either user captured/uploaded cover or validated candidate URL)
    const validCoverUrl =
      userCapturedCoverPath && isValidLibraryCoverUrl(userCapturedCoverPath)
        ? userCapturedCoverPath
        : candidateCoverUrl && isValidLibraryCoverUrl(candidateCoverUrl)
        ? candidateCoverUrl
        : null;

    const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;
    const userConfirmationToken = `CONFIRM_PROCESS_BOOKSHELF_${crypto.randomUUID()}`;

    const candidatePayload = {
      title,
      authorName,
      status: status || 'want_to_read',
      publicationYear: publicationYear ?? undefined,
      publisher: publisher ?? undefined,
      language: language ?? undefined,
      primaryIsbn: isbn ?? undefined,
      coverUrl: validCoverUrl ?? undefined,
      provider: provider || 'bookshelf_scan',
      providerRecordId: providerId ?? undefined,
      metadataSource: validCoverUrl ? 'catalog' : 'manual',
      ingestionSource: 'bookshelf_scan',
      userConfirmationToken,
      requestId,
    };

    try {
      const { data: rpcRes, error: rpcError } = await supabase.rpc('resolve_and_process_library_candidate', {
        p_candidate: candidatePayload,
      });

      if (rpcError) {
        const errMsg = `"${title}": Unable to process book (${rpcError.message})`;
        errors.push(errMsg);
        itemOutcomes.push({
          spineId,
          title,
          outcome: 'failed',
          error: rpcError.message,
        });
      } else if (rpcRes && typeof rpcRes === 'object') {
        const resObj = rpcRes as Record<string, unknown>;
        if (resObj.success === false) {
          const errMsg = `"${title}": ${resObj.error || 'Failed to process book'}`;
          errors.push(errMsg);
          itemOutcomes.push({
            spineId,
            title,
            outcome: 'failed',
            error: String(resObj.error || 'Failed to process book'),
          });
        } else {
          const entryId = resObj.entryId ? String(resObj.entryId) : undefined;
          const workId = resObj.workId ? String(resObj.workId) : undefined;
          const editionId = resObj.editionId ? String(resObj.editionId) : undefined;
          const resolutionAction = String(resObj.action || '');

          let outcome: ItemBatchOutcome['outcome'] = 'added_new_work';
          if (resolutionAction === 'created_new_work' || resolutionAction === 'created_new_edition') {
            if (entryId) {
              addedEntryIds.push(entryId);
              outcome = 'added_new_work';
            } else {
              outcome = 'linked_new_edition';
            }
          } else if (resolutionAction === 'matched_existing_entry' || resolutionAction === 'already_in_library') {
            outcome = 'already_in_library';
          } else if (resolutionAction === 'linked_existing_work') {
            outcome = 'linked_new_edition';
          }

          itemOutcomes.push({
            spineId,
            title,
            outcome,
            entryId,
            workId,
            editionId,
          });
        }
      }
    } catch (err: unknown) {
      const errMsg = `"${title}": ${err instanceof Error ? err.message : String(err)}`;
      errors.push(errMsg);
      itemOutcomes.push({
        spineId,
        title,
        outcome: 'failed',
        error: errMsg,
      });
    }
  }

  revalidatePath('/library');

  return {
    success: addedEntryIds.length > 0 || itemOutcomes.some((i) => i.outcome !== 'failed'),
    totalProcessed: confirmedBooks.length,
    addedEntryIds,
    itemOutcomes,
    errors,
  };
}

export async function analyzeBookshelfVisionAction(
  croppedImageDataUrl: string,
  scanRequestIdParam?: string
): Promise<EnhanceSpinesResult> {
  const startTime = Date.now();
  const scanRequestId = scanRequestIdParam || crypto.randomUUID();

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      enhancedSpines: [],
      error: 'Authentication required',
      diagnostics: {
        scanRequestId,
        providerId: 'unknown',
        resolvedModel: 'unknown',
        imageMimeType: 'unknown',
        dataUrlLength: croppedImageDataUrl?.length || 0,
        decodedByteSize: 0,
        httpStatus: 401,
        rawResponseCharCount: 0,
        hasParts: false,
        extractedTextCharCount: 0,
        jsonParseSuccess: false,
        rawBooksCount: 0,
        schemaValidBooksCount: 0,
        serverReturnedBooksCount: 0,
      },
    };
  }

  // Validate croppedImageDataUrl payload
  if (!croppedImageDataUrl || typeof croppedImageDataUrl !== 'string') {
    return {
      success: false,
      enhancedSpines: [],
      error: `Invalid or missing image payload (scanRequestId: ${scanRequestId})`,
      errorCategory: 'invalid_response',
    };
  }

  let mimeType = 'image/jpeg';
  let base64Data = '';

  if (croppedImageDataUrl.startsWith('data:')) {
    const parts = croppedImageDataUrl.split(',');
    const mimeMatch = parts[0].match(/data:(image\/[a-zA-Z+]+);/);
    if (mimeMatch) mimeType = mimeMatch[1];
    base64Data = parts[1] || '';
  } else {
    base64Data = croppedImageDataUrl;
  }

  const imageBuffer = Buffer.from(base64Data, 'base64');
  const decodedByteSize = imageBuffer.length;

  if (decodedByteSize < 100) {
    return {
      success: false,
      enhancedSpines: [],
      error: `Image payload is empty or corrupted (${decodedByteSize} bytes, scanRequestId: ${scanRequestId})`,
      errorCategory: 'invalid_response',
      diagnostics: {
        scanRequestId,
        userId: user.id,
        providerId: 'unknown',
        resolvedModel: 'unknown',
        imageMimeType: mimeType,
        dataUrlLength: croppedImageDataUrl.length,
        decodedByteSize,
        httpStatus: 400,
        rawResponseCharCount: 0,
        hasParts: false,
        extractedTextCharCount: 0,
        jsonParseSuccess: false,
        rawBooksCount: 0,
        schemaValidBooksCount: 0,
        serverReturnedBooksCount: 0,
      },
    };
  }

  const requestReceivedTimestamp = new Date().toISOString();
  console.log(`[VisionAI Request Received] scanRequestId=${scanRequestId} timestamp=${requestReceivedTimestamp} userId=${user.id} bytes=${decodedByteSize} mime=${mimeType}`);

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
      error: `No active AI provider connected. Connect your API key in Profile → AI & Data Providers. (scanRequestId: ${scanRequestId})`,
      errorCategory: 'no_provider',
      diagnostics: {
        scanRequestId,
        userId: user.id,
        providerId: 'none',
        resolvedModel: 'none',
        imageMimeType: mimeType,
        dataUrlLength: croppedImageDataUrl.length,
        decodedByteSize,
        httpStatus: 400,
        rawResponseCharCount: 0,
        hasParts: false,
        extractedTextCharCount: 0,
        jsonParseSuccess: false,
        rawBooksCount: 0,
        schemaValidBooksCount: 0,
        serverReturnedBooksCount: 0,
      },
    };
  }

  const providerId = creds.provider_id as ProviderId;
  const adapter = getProviderAdapter(providerId);

  if (!adapter || !adapter.analyzeBookshelfVision) {
    return {
      success: false,
      enhancedSpines: [],
      error: `Connected provider ${providerId} does not support vision bookshelf analysis. (scanRequestId: ${scanRequestId})`,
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

  console.log(`[Provider Resolution Reached] scanRequestId=${scanRequestId} providerId=${providerId} model=${creds.preferred_model || adapter.descriptor.defaultModel}`);

  const imageArrayBuffer = imageBuffer.buffer.slice(
    imageBuffer.byteOffset,
    imageBuffer.byteOffset + imageBuffer.byteLength
  ) as ArrayBuffer;

  console.log(`[Gemini Request Dispatched] scanRequestId=${scanRequestId} targetModel=${creds.preferred_model || adapter.descriptor.defaultModel}`);

  const visionRes = await adapter.analyzeBookshelfVision(imageArrayBuffer, apiKey, {
    endpointUrl: creds.endpoint_url || undefined,
    modelId: creds.preferred_model || adapter.descriptor.defaultModel,
    scanRequestId,
    imageMimeType: mimeType,
    dataUrlLength: croppedImageDataUrl.length,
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

  if (visionRes.diagnostics) {
    visionRes.diagnostics.userId = user.id;
  }

  if (!visionRes.success) {
    return {
      success: false,
      enhancedSpines: [],
      modelUsed: creds.preferred_model || adapter.descriptor.defaultModel,
      diagnostics: visionRes.diagnostics,
      error: visionRes.error || `Vision analysis failed. (scanRequestId: ${scanRequestId})`,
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

  if (visionRes.diagnostics) {
    visionRes.diagnostics.serverReturnedBooksCount = enhancedSpines.length;
  }

  return {
    success: true,
    rawSpines: visionRes.spines,
    enhancedSpines,
    modelUsed: creds.preferred_model || adapter.descriptor.defaultModel,
    diagnostics: visionRes.diagnostics,
  };
}

export async function enhanceUnresolvedSpinesAction(
  croppedImageDataUrl: string
): Promise<EnhanceSpinesResult> {
  return analyzeBookshelfVisionAction(croppedImageDataUrl);
}
