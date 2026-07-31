import type { ProviderAdapter, ProviderDescriptor, VisionBookshelfResult, VisionDiagnostics, VisionSpineEvidence } from '../types';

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
 * Normalizes raw book items from Gemini JSON responses.
 * Maps alternative keys (title/bookTitle/name, author/authors/writer, bbox/bounding_box).
 */
export function normalizeRawBookItem(raw: Record<string, unknown>, idx: number): VisionSpineEvidence | null {
  if (!raw || typeof raw !== 'object') return null;

  const rawTitle =
    raw.title || raw.bookTitle || raw.book_title || raw.name || raw.book || raw.proposedTitle || '';
  const rawAuthor =
    raw.author || raw.authors || raw.writer || raw.author_name || raw.authorName || raw.proposedAuthor || '';

  const rawVisibleText = raw.visible_text || raw.visibleText || raw.text || raw.spine_text || raw.spineText || [];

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
  const finalAuthor = authorStr || (visibleList.length > 1 ? visibleList[1] : '');

  if (!finalTitle && !finalAuthor && visibleList.length === 0) {
    return null;
  }

  const rawBbox = raw.bounding_box || raw.boundingBox || raw.bbox || raw.box || raw.location || raw.rect;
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

  const rawConf = raw.confidence ?? raw.score ?? raw.certainty ?? raw.prob ?? 80;
  const numConf = Number(rawConf);
  const confidence = isNaN(numConf) ? 80 : Math.min(100, Math.max(0, numConf <= 1 ? numConf * 100 : numConf));

  return {
    spineId: `spine-ai-${idx + 1}`,
    proposedTitle: finalTitle || `Book suggestion #${idx + 1}`,
    proposedAuthor: finalAuthor || '',
    title: finalTitle || `Book suggestion #${idx + 1}`,
    author: finalAuthor || '',
    visibleText: visibleList,
    boundingBox: bbox,
    overallConfidence: Math.round(confidence),
  };
}

export class GeminiAdapter implements ProviderAdapter {
  descriptor = GEMINI_DESCRIPTOR;

  /**
   * Dynamically fetches currently available vision-capable Gemini models for the provided API key.
   */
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
    const extractedText = (parts?.[0]?.text as string) || '';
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

    if (!extractedJson) {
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
        error: `Gemini returned a response, but its format could not be parsed. (scanRequestId: ${scanRequestId})`,
        errorCategory: 'invalid_response',
      };
    }

    let rawBookItems: Array<Record<string, unknown>> = [];
    if (Array.isArray(extractedJson)) {
      rawBookItems = extractedJson as Array<Record<string, unknown>>;
    } else if (typeof extractedJson === 'object' && extractedJson !== null) {
      const obj = extractedJson as Record<string, unknown>;
      const possibleArray = obj.books || obj.spines || obj.candidates || obj.results || obj.items;
      if (Array.isArray(possibleArray)) {
        rawBookItems = possibleArray as Array<Record<string, unknown>>;
      } else {
        rawBookItems = [obj];
      }
    }

    const rawBooksCount = rawBookItems.length;

    const spines: VisionSpineEvidence[] = [];
    for (let i = 0; i < rawBookItems.length; i++) {
      const normalized = normalizeRawBookItem(rawBookItems[i], i);
      if (normalized) {
        spines.push(normalized);
      }
    }

    const schemaValidBooksCount = spines.length;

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
      jsonParseSuccess: true,
      rawBooksCount,
      schemaValidBooksCount,
      serverReturnedBooksCount: spines.length,
    };

    if (spines.length === 0) {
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
      spines,
      modelUsed: model,
      latencyMs: Date.now() - startTime,
      diagnostics,
    };
  }
}
