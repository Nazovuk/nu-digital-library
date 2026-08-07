import type {
  ParserDiagnostics,
  ProviderAdapter,
  ProviderDescriptor,
  RejectedItemDiagnostic,
  SingleCoverVisionResult,
  VisionBookshelfResult,
  VisionDiagnostics,
  VisionSpineEvidence,
} from '../types';

export const GEMINI_DESCRIPTOR: ProviderDescriptor = {
  id: 'gemini',
  name: 'Google Gemini',
  description: 'Uses your configured vision-capable model',
  category: 'user_connected',
  requiresCredential: true,
  acceptsImages: true,
  billingType: 'user_billed',
  defaultModel: 'gemini-3.6-flash',
  availableModels: [
    {
      modelId: 'gemini-3.6-flash',
      name: 'Gemini 3.6 Flash (Recommended Production Vision)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 5,
      maxImageResolution: 3072,
      maxEstimatedTokens: 4096,
    },
    {
      modelId: 'gemini-3.5-flash',
      name: 'Gemini 3.5 Flash (Fast Multimodal)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 5,
      maxImageResolution: 3072,
      maxEstimatedTokens: 4096,
    },
    {
      modelId: 'gemini-3.5-pro',
      name: 'Gemini 3.5 Pro (Deep Reasoning)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 10,
      maxImageResolution: 4096,
      maxEstimatedTokens: 4096,
    },
  ],
  docsUrl: 'https://aistudio.google.com/app/apikey',
  pricingNotes: 'Free Tier — no billing configured. Requires personal Google AI Studio API key.',
  capabilities: ['vision.bookshelf'],
};

const LIKELY_TITLE_KEYS = [
  'title',
  'booktitle',
  'book_title',
  'name',
  'detectedtitle',
  'visibletitle',
  'spinetitle',
  'proposedtitle',
  'book',
];

/**
 * Robustly extracts JSON structure from raw model text response.
 * Handles fenced markdown blocks, top-level arrays, objects, and extra explanatory text.
 */
export function extractJsonFromText(rawText: string): unknown {
  if (!rawText || !rawText.trim()) return null;

  // Clean markdown code fences (```json ... ``` or ``` ... ```)
  const cleaned = rawText.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();

  // Try direct JSON parse first
  try {
    return JSON.parse(cleaned);
  } catch {
    // Fall back to boundary searches
  }

  // Locate first '{' and matching last '}'
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    } catch {
      // Continue
    }
  }

  // Locate first '[' and matching last ']'
  const firstBracket = cleaned.indexOf('[');
  const lastBracket = cleaned.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    try {
      return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
    } catch {
      // Continue
    }
  }

  return null;
}

/**
 * Recursively searches a parsed JSON object for the first array containing book objects.
 */
export function findBookArrayInObject(
  data: unknown,
  currentPath = ''
): { array: Array<Record<string, unknown>>; path: string } | null {
  if (!data) return null;

  if (Array.isArray(data)) {
    const isBookArray = data.some(
      (item) =>
        item &&
        typeof item === 'object' &&
        Object.keys(item).some((k) => LIKELY_TITLE_KEYS.includes(k.toLowerCase()))
    );
    if (isBookArray || data.length > 0) {
      return { array: data as Array<Record<string, unknown>>, path: currentPath || 'root' };
    }
  }

  if (typeof data === 'object' && data !== null) {
    const obj = data as Record<string, unknown>;
    const priorityKeys = ['books', 'spines', 'items', 'results', 'detectedBooks', 'candidates', 'bookshelf'];

    for (const key of priorityKeys) {
      if (key in obj) {
        const val = obj[key];
        const res = findBookArrayInObject(val, currentPath ? `${currentPath}.${key}` : key);
        if (res) return res;
      }
    }

    for (const key of Object.keys(obj)) {
      if (!priorityKeys.includes(key)) {
        const val = obj[key];
        const res = findBookArrayInObject(val, currentPath ? `${currentPath}.${key}` : key);
        if (res) return res;
      }
    }
  }

  return null;
}

/**
 * Normalizes candidate item fields independently.
 * Accepts partial candidates; fills missing authors with "Unknown Author" and missing bounding box with fallbacks.
 */
export function normalizeAndValidateItem(
  raw: unknown,
  index: number
): { item: VisionSpineEvidence | null; rejectionReason: string | null } {
  if (!raw || typeof raw !== 'object') {
    return { item: null, rejectionReason: 'Item is not an object' };
  }

  const r = raw as Record<string, unknown>;
  const keys = Object.keys(r);

  const rawTitle =
    r.title ||
    r.bookTitle ||
    r.book_title ||
    r.name ||
    r.detectedTitle ||
    r.visibleTitle ||
    r.spineTitle ||
    r.proposedTitle ||
    r.book ||
    '';

  const rawAuthor =
    r.author ||
    r.writer ||
    r.authors ||
    r.authorName ||
    r.detectedAuthor ||
    r.visibleAuthor ||
    r.proposedAuthor ||
    r.author_name ||
    '';

  const rawVisibleText = r.visible_text || r.visibleText || r.text || r.spine_text || r.spineText || [];

  let visibleList: string[] = [];
  if (Array.isArray(rawVisibleText)) {
    visibleList = rawVisibleText.map((v) => String(v).trim()).filter(Boolean);
  } else if (typeof rawVisibleText === 'string' && rawVisibleText.trim()) {
    visibleList = [rawVisibleText.trim()];
  }

  let authorStr = '';
  if (Array.isArray(rawAuthor)) {
    authorStr = rawAuthor.map((a) => String(a).trim()).filter(Boolean).join(', ');
  } else if (rawAuthor) {
    authorStr = String(rawAuthor).trim();
  }

  const titleStr = String(rawTitle).trim();
  const finalTitle = titleStr || visibleList[0] || '';
  const finalAuthor = authorStr || (visibleList.length > 1 ? visibleList[1] : '') || 'Unknown Author';

  const isTitleValid = finalTitle.length >= 2;
  const isVisibleTextValid = visibleList.some((t) => t.length >= 3 && /[a-zA-ZğĞıİöÖşŞüÜçÇ]/.test(t));

  if (!isTitleValid && !isVisibleTextValid) {
    return {
      item: null,
      rejectionReason: `Missing non-empty title or visible text (found keys: ${keys.join(', ') || 'none'})`,
    };
  }

  const rawBbox = r.boundingBox || r.bounding_box || r.bbox || r.box || r.coordinates || r.location || r.region || r.rect;
  let bbox: { x: number; y: number; width: number; height: number } | null = null;

  if (rawBbox && typeof rawBbox === 'object') {
    const b = rawBbox as Record<string, unknown>;
    const x = Number(b.x ?? b.left ?? 0);
    const y = Number(b.y ?? b.top ?? 0);
    const width = Number(b.width ?? b.w ?? 0.1);
    const height = Number(b.height ?? b.h ?? 0.8);
    bbox = {
      x: isNaN(x) ? 0 : Math.max(0, Math.min(1, x)),
      y: isNaN(y) ? 0 : Math.max(0, Math.min(1, y)),
      width: isNaN(width) || width <= 0 ? 0.1 : Math.max(0.01, Math.min(1, width)),
      height: isNaN(height) || height <= 0 ? 0.8 : Math.max(0.01, Math.min(1, height)),
    };
  }

  const rawConf = r.confidence ?? r.score ?? r.probability ?? r.certainty ?? r.prob ?? 80;
  const numConf = Number(rawConf);
  const confidence = isNaN(numConf) ? 80 : Math.min(100, Math.max(0, numConf <= 1 ? numConf * 100 : numConf));

  return {
    item: {
      spineId: `spine-ai-${index + 1}`,
      proposedTitle: finalTitle || `Book suggestion #${index + 1}`,
      proposedAuthor: finalAuthor,
      title: finalTitle || `Book suggestion #${index + 1}`,
      author: finalAuthor,
      visibleText: visibleList,
      boundingBox: bbox,
      overallConfidence: Math.round(confidence),
    },
    rejectionReason: null,
  };
}

/**
 * Fallback line-by-line prose parser when structured JSON extraction yields 0 items.
 */
export function parseProseTextFallback(rawText: string): VisionSpineEvidence[] {
  if (!rawText || !rawText.trim()) return [];
  const lines = rawText.split('\n').map((l) => l.trim()).filter(Boolean);
  const results: VisionSpineEvidence[] = [];

  const patterns = [
    /^(?:\d+[\.\)]|\*|\-|\•)?\s*["'“]?([^"'\-\—\:]+?)["'”]?\s*(?:\-\-|—|\-|by|:\s*)\s*["'“]?([^"'\n]+?)["'”]?$/i,
    /^(?:\d+[\.\)]|\*|\-|\•)?\s*["'“]?([^"'\(\)]+?)["'”]?\s*\(([^"'\(\)]+)\)$/i,
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('{') || line.startsWith('}') || line.startsWith('[') || line.startsWith(']') || line.startsWith('```')) {
      continue;
    }

    let matchedTitle = '';
    let matchedAuthor = '';

    for (const pattern of patterns) {
      const match = line.match(pattern);
      if (match && match[1]?.trim()) {
        matchedTitle = match[1].trim();
        matchedAuthor = match[2]?.trim() || 'Unknown Author';
        break;
      }
    }

    if (!matchedTitle && line.length >= 4 && !line.includes(':') && /[a-zA-ZğĞıİöÖşŞüÜçÇ]/.test(line)) {
      matchedTitle = line.replace(/^(?:\d+[\.\)]|\*|\-|\•)\s*/, '').trim();
      matchedAuthor = 'Unknown Author';
    }

    if (matchedTitle && matchedTitle.length >= 2) {
      results.push({
        spineId: `spine-prose-${results.length + 1}`,
        proposedTitle: matchedTitle,
        proposedAuthor: matchedAuthor,
        title: matchedTitle,
        author: matchedAuthor,
        visibleText: [matchedTitle],
        overallConfidence: 60,
      });
    }
  }

  return results;
}

export class GeminiAdapter implements ProviderAdapter {
  descriptor = GEMINI_DESCRIPTOR;

  async getAvailableVisionModels(apiKey: string): Promise<string[]> {
    const fallbackList = ['gemini-3.6-flash', 'gemini-3.5-flash'];
    if (!apiKey || !apiKey.trim()) return fallbackList;

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey.trim()}`;
      const res = await fetch(url);
      if (!res.ok) return fallbackList;

      const data = await res.json();
      const modelsList: Array<{ name: string; supportedGenerationMethods?: string[] }> = data.models || [];
      const visionModels = modelsList
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''))
        .filter(
          (m) =>
            !m.includes('1.5') &&
            !m.includes('2.0') &&
            !m.includes('2.5') &&
            !m.includes('preview') &&
            !m.includes('tts') &&
            !m.includes('robotics') &&
            !m.includes('computer-use')
        );

      const prioritized: string[] = [];
      if (visionModels.includes('gemini-3.6-flash')) prioritized.push('gemini-3.6-flash');
      if (visionModels.includes('gemini-3.5-flash')) prioritized.push('gemini-3.5-flash');

      for (const m of visionModels) {
        if (!prioritized.includes(m)) prioritized.push(m);
      }

      return prioritized.length > 0 ? prioritized : fallbackList;
    } catch {
      return fallbackList;
    }
  }

  async healthCheck(apiKey?: string, _endpointUrl?: string, modelId?: string): Promise<{ ok: boolean; message: string }> {
    if (!apiKey || apiKey.trim() === '') {
      return { ok: false, message: 'Gemini API key is required.' };
    }

    const availableModels = await this.getAvailableVisionModels(apiKey);
    const targetModel =
      modelId && !modelId.includes('2.5') && availableModels.includes(modelId)
        ? modelId
        : availableModels[0] || 'gemini-3.6-flash';

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}?key=${apiKey.trim()}`;
      const res = await fetch(url);

      if (!res.ok) {
        if (res.status === 404) {
          return {
            ok: false,
            message: `Model ${targetModel} unavailable (404). Please update to a newer model.`,
          };
        }
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          return { ok: false, message: 'Invalid Gemini API Key or authentication failure.' };
        }
        if (res.status === 429) {
          return {
            ok: false,
            message: 'Gemini quota exhausted (429). Free Tier — no billing configured. Please use Quick Scan (Free).',
          };
        }
        return { ok: false, message: `Gemini API validation failed (${res.status}).` };
      }

      return {
        ok: true,
        message: `Gemini connection active (${targetModel}). Free Tier — no billing configured.`,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, message: `Network error connecting to Gemini: ${msg}` };
    }
  }

  async analyzeBookshelfVision(
    imageBlob: Blob | ArrayBuffer,
    apiKey: string,
    options?: {
      endpointUrl?: string;
      modelId?: string;
      scanRequestId?: string;
      imageMimeType?: string;
      dataUrlLength?: number;
    }
  ): Promise<VisionBookshelfResult> {
    const startTime = Date.now();
    const scanRequestId = options?.scanRequestId || crypto.randomUUID();

    let model = options?.modelId;
    if (!model || model.includes('2.5') || model.includes('2.0') || model.includes('1.5')) {
      const available = await this.getAvailableVisionModels(apiKey);
      model = available[0] || 'gemini-3.6-flash';
    }

    const imageBuffer = Buffer.from(imageBlob instanceof Blob ? await imageBlob.arrayBuffer() : imageBlob);
    const decodedByteSize = imageBuffer.length;
    const base64Image = imageBuffer.toString('base64');
    const mimeType = options?.imageMimeType || 'image/jpeg';
    const dataUrlLength = options?.dataUrlLength || base64Image.length + 23;

    const prompt = `Analyze this bookshelf photograph containing a row of upright books.

Return ONLY a JSON object conforming strictly to this schema:
{
  "books": [
    {
      "title": "string or null",
      "author": "string or null",
      "visible_text": ["string"],
      "bounding_box": {
        "x": 0.0,
        "y": 0.0,
        "width": 0.0,
        "height": 0.0
      },
      "confidence": 0
    }
  ]
}

Rules:
1. Identify ONLY physically visible upright books in the photo.
2. Bounding boxes use normalized coordinates [0.0 to 1.0] relative to the submitted image (x, y, width, height).
3. Do NOT invent hidden books.
4. Do NOT invent ISBNs, publishers, publication years, or editions.
5. Return null for title or author when uncertain.
6. Preserve Turkish characters (e.g. ı, İ, ş, Ş, ğ, Ğ, ü, Ü, ö, Ö, ç, Ç) exactly as visible.`;

    const makeRequestWithRetry = async (targetModel: string) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${apiKey.trim()}`;
      let attempts = 0;
      let lastRes: Response | null = null;
      while (attempts < 3) {
        attempts++;
        try {
          lastRes = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: prompt },
                    { inline_data: { mime_type: mimeType, data: base64Image } },
                  ],
                },
              ],
              generationConfig: {
                response_mime_type: 'application/json',
                temperature: 0.1,
              },
            }),
          });
          if (lastRes.ok || (lastRes.status !== 503 && lastRes.status !== 502 && lastRes.status !== 500 && lastRes.status !== 429)) {
            return lastRes;
          }
        } catch {
          // Retry
        }
        if (attempts < 3) {
          await new Promise((r) => setTimeout(r, 1000 * attempts));
        }
      }
      return lastRes!;
    };

    let res: Response;
    try {
      res = await makeRequestWithRetry(model);

      if (!res.ok) {
        const errText = await res.text();
        const isUnavailable =
          res.status === 404 ||
          errText.toLowerCase().includes('no longer available') ||
          errText.toLowerCase().includes('not_found');

        if (isUnavailable) {
          const available = await this.getAvailableVisionModels(apiKey);
          const fallbackModel = available.find((m) => m !== model) || 'gemini-3.6-flash';

          console.log(`[Gemini Auto-Migration] Model ${model} unavailable (404). Retrying with ${fallbackModel}...`);
          res = await makeRequestWithRetry(fallbackModel);
          model = fallbackModel;

          if (!res.ok) {
            const secondErrText = await res.text();
            const diagnostics: VisionDiagnostics = {
              scanRequestId,
              providerId: 'gemini',
              resolvedModel: fallbackModel,
              imageMimeType: mimeType,
              dataUrlLength,
              decodedByteSize,
              httpStatus: res.status,
              contentType: res.headers.get('content-type') || undefined,
              rawResponseCharCount: secondErrText.length,
              hasParts: false,
              extractedTextCharCount: 0,
              jsonParseSuccess: false,
              rawBooksCount: 0,
              schemaValidBooksCount: 0,
              serverReturnedBooksCount: 0,
            };
            return {
              success: false,
              spines: [],
              modelUsed: fallbackModel,
              latencyMs: Date.now() - startTime,
              diagnostics,
              error: `Model ${fallbackModel} unavailable (404): ${secondErrText.slice(0, 200)}`,
              errorCategory: 'model_unavailable',
            };
          }
        } else {
          const isQuota =
            res.status === 429 ||
            errText.toLowerCase().includes('quota') ||
            errText.toLowerCase().includes('resource_exhausted');
          const isAuth = res.status === 400 || res.status === 401 || res.status === 403;

          const diagnostics: VisionDiagnostics = {
            scanRequestId,
            providerId: 'gemini',
            resolvedModel: model,
            imageMimeType: mimeType,
            dataUrlLength,
            decodedByteSize,
            httpStatus: res.status,
            contentType: res.headers.get('content-type') || undefined,
            rawResponseCharCount: errText.length,
            hasParts: false,
            extractedTextCharCount: 0,
            jsonParseSuccess: false,
            rawBooksCount: 0,
            schemaValidBooksCount: 0,
            serverReturnedBooksCount: 0,
          };

          return {
            success: false,
            spines: [],
            modelUsed: model,
            latencyMs: Date.now() - startTime,
            diagnostics,
            error: isQuota
              ? 'Gemini Free Tier quota exhausted. Free Tier — no billing configured. Please switch to Quick Scan (Free).'
              : `Gemini API error (${res.status}): ${errText.slice(0, 200)}`,
            errorCategory: isQuota ? 'rate_limit' : isAuth ? 'auth_error' : 'api_error',
          };
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const diagnostics: VisionDiagnostics = {
        scanRequestId,
        providerId: 'gemini',
        resolvedModel: model,
        imageMimeType: mimeType,
        dataUrlLength,
        decodedByteSize,
        httpStatus: 0,
        rawResponseCharCount: 0,
        hasParts: false,
        extractedTextCharCount: 0,
        jsonParseSuccess: false,
        rawBooksCount: 0,
        schemaValidBooksCount: 0,
        serverReturnedBooksCount: 0,
      };

      return {
        success: false,
        spines: [],
        modelUsed: model,
        latencyMs: Date.now() - startTime,
        diagnostics,
        error: `Network error connecting to Gemini: ${msg}`,
        errorCategory: 'network_error',
      };
    }

    const contentType = res.headers.get('content-type') || undefined;
    const rawResponseText = await res.text();
    const rawResponseCharCount = rawResponseText.length;

    let candidateObj: Record<string, unknown> | null = null;
    try {
      candidateObj = JSON.parse(rawResponseText);
    } catch {
      // Ignored
    }

    const candidate0 = (candidateObj?.candidates as Array<Record<string, unknown>>)?.[0];
    const finishReason = (candidate0?.finishReason as string) || undefined;
    const parts = (candidate0?.content as Record<string, unknown>)?.parts as Array<Record<string, unknown>>;
    const hasParts = Boolean(parts && parts.length > 0);

    // Concatenate all text parts if multiple exist
    const extractedTextParts: string[] = [];
    if (parts && Array.isArray(parts)) {
      for (const p of parts) {
        if (typeof p?.text === 'string') {
          extractedTextParts.push(p.text);
        }
      }
    }

    const extractedText = extractedTextParts.join('\n');
    const extractedTextCharCount = extractedText.length;

    if (!extractedText || !extractedText.trim()) {
      const diagnostics: VisionDiagnostics = {
        scanRequestId,
        providerId: 'gemini',
        resolvedModel: model,
        imageMimeType: mimeType,
        dataUrlLength,
        decodedByteSize,
        httpStatus: res.status,
        contentType,
        finishReason,
        rawResponseCharCount,
        hasParts,
        extractedTextCharCount: 0,
        jsonParseSuccess: false,
        rawBooksCount: 0,
        schemaValidBooksCount: 0,
        serverReturnedBooksCount: 0,
      };

      return {
        success: false,
        spines: [],
        modelUsed: model,
        latencyMs: Date.now() - startTime,
        diagnostics,
        error: `Gemini returned no content. Finish reason: ${finishReason || 'unknown'} (scanRequestId: ${scanRequestId})`,
        errorCategory: 'invalid_response',
      };
    }

    const extractedJson = extractJsonFromText(extractedText);
    const topLevelType: ParserDiagnostics['topLevelType'] = Array.isArray(extractedJson)
      ? 'array'
      : typeof extractedJson === 'object' && extractedJson !== null
      ? 'object'
      : typeof extractedJson === 'string'
      ? 'string'
      : 'null';

    const topLevelKeys =
      topLevelType === 'object' ? Object.keys(extractedJson as Record<string, unknown>) : [];

    const foundArray = findBookArrayInObject(extractedJson);
    const rawBookItems = foundArray?.array || [];
    const detectedArrayPath = foundArray?.path;

    const acceptedSpines: VisionSpineEvidence[] = [];
    const rejectedDiagnostics: RejectedItemDiagnostic[] = [];

    for (let i = 0; i < rawBookItems.length; i++) {
      const rawItem = rawBookItems[i];
      const availableKeys = rawItem && typeof rawItem === 'object' ? Object.keys(rawItem) : [];
      const normalized = normalizeAndValidateItem(rawItem, i);

      if (normalized.item) {
        acceptedSpines.push(normalized.item);
      } else {
        rejectedDiagnostics.push({
          index: i,
          availableKeys,
          rejectionReason: normalized.rejectionReason || 'Validation failed',
        });
      }
    }

    // Line-by-line prose fallback if structured array yields 0 items
    if (acceptedSpines.length === 0 && extractedText.trim().length > 0) {
      console.log(`[Prose Fallback] Structured array yielded 0 items. Running parseProseTextFallback...`);
      const fallbackSpines = parseProseTextFallback(extractedText);
      for (const fs of fallbackSpines) {
        acceptedSpines.push(fs);
      }
    }

    const parserDiagnostics: ParserDiagnostics = {
      scanRequestId,
      httpStatus: res.status,
      finishReason,
      responseTextLength: extractedTextCharCount,
      topLevelType,
      topLevelKeys,
      detectedArrayPath,
      rawItemCount: rawBookItems.length,
      acceptedItemCount: acceptedSpines.length,
      rejectedItems: rejectedDiagnostics,
    };

    const diagnostics: VisionDiagnostics = {
      scanRequestId,
      providerId: 'gemini',
      resolvedModel: model,
      imageMimeType: mimeType,
      dataUrlLength,
      decodedByteSize,
      httpStatus: res.status,
      contentType,
      finishReason,
      rawResponseCharCount,
      hasParts,
      extractedTextCharCount,
      jsonParseSuccess: Boolean(extractedJson),
      rawBooksCount: rawBookItems.length,
      schemaValidBooksCount: acceptedSpines.length,
      serverReturnedBooksCount: acceptedSpines.length,
      parserDiagnostics,
    };

    if (acceptedSpines.length === 0) {
      return {
        success: false,
        spines: [],
        modelUsed: model,
        latencyMs: Date.now() - startTime,
        diagnostics,
        error: `Gemini returned a response, but zero usable book candidates were found. (scanRequestId: ${scanRequestId})`,
        errorCategory: 'invalid_response',
      };
    }

    return {
      success: true,
      spines: acceptedSpines,
      modelUsed: model,
      latencyMs: Date.now() - startTime,
      diagnostics,
    };
  }

  async analyzeSingleCoverVision(
    imageBlob: Blob | ArrayBuffer,
    apiKey: string,
    options?: {
      scanRequestId?: string;
      imageMimeType?: string;
    }
  ): Promise<SingleCoverVisionResult | null> {
    const available = await this.getAvailableVisionModels(apiKey).catch(() => ['gemini-3.6-flash']);
    const model = available[0] || 'gemini-3.6-flash';

    const imageBuffer = Buffer.from(imageBlob instanceof Blob ? await imageBlob.arrayBuffer() : imageBlob);
    const base64Image = imageBuffer.toString('base64');
    const mimeType = options?.imageMimeType || 'image/jpeg';

    const prompt = `Analyze this single book cover photograph. Extract strictly the text and metadata visible on the front cover.

Return ONLY a JSON object conforming strictly to this schema:
{
  "isFrontCover": true,
  "title": "string or null",
  "author": "string or null",
  "translator": "string or null",
  "publisher": "string or null",
  "languageHint": "string or null",
  "confidence": 90
}

Rules:
1. Read ONLY physically visible evidence from the front cover image.
2. Do NOT invent ISBNs, publication years, or missing edition details.
3. Do NOT classify translators or editors as author.
4. Do NOT classify marketing subheads (e.g. "REVISED AND EXPANDED", "BESTSELLER", "NUMBER ONE") as title or author.
5. Preserve Turkish characters (e.g. ı, İ, ş, Ş, ğ, Ğ, ü, Ü, ö, Ö, ç, Ç) exactly as visible on the cover.
6. Return null for title or author if uncertain.`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
    let attempts = 0;
    while (attempts < 2) {
      attempts++;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inline_data: { mime_type: mimeType, data: base64Image } },
                ],
              },
            ],
          }),
        });

        if (!res.ok) continue;

        const data = (await res.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ text?: string }>;
            };
          }>;
        };

        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as Partial<SingleCoverVisionResult>;
          return {
            isFrontCover: typeof parsed.isFrontCover === 'boolean' ? parsed.isFrontCover : true,
            title: parsed.title || null,
            author: parsed.author || null,
            translator: parsed.translator || null,
            publisher: parsed.publisher || null,
            languageHint: parsed.languageHint || null,
            confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 80,
          };
        }
      } catch {
        // Fall back or retry
      }
    }
    return null;
  }
}
