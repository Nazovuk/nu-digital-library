import type { ProviderAdapter, ProviderDescriptor, VisionBookshelfResult, VisionSpineEvidence } from '../types';
import { z } from 'zod';

const geminiBookSchema = z.object({
  title: z.preprocess((val) => (val === null || val === undefined ? '' : String(val)), z.string()),
  author: z.preprocess((val) => (val === null || val === undefined ? '' : String(val)), z.string()),
  visible_text: z.preprocess((val) => {
    if (Array.isArray(val)) return val.map(String);
    if (typeof val === 'string' && val.trim()) return [val.trim()];
    return [];
  }, z.array(z.string())),
  bounding_box: z
    .preprocess((val) => {
      if (!val || typeof val !== 'object') return { x: 0, y: 0, width: 0.1, height: 0.8 };
      const obj = val as Record<string, unknown>;
      return {
        x: Number(obj.x) || 0,
        y: Number(obj.y) || 0,
        width: Number(obj.width) || 0.1,
        height: Number(obj.height) || 0.8,
      };
    }, z.object({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number(),
    }))
    .optional()
    .default({ x: 0, y: 0, width: 0.1, height: 0.8 }),
  confidence: z.preprocess((val) => {
    const num = Number(val);
    return isNaN(num) ? 80 : Math.min(100, Math.max(0, num));
  }, z.number().default(80)),
});

const geminiVisionResponseSchema = z.object({
  books: z.array(geminiBookSchema).optional().default([]),
});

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

export class GeminiAdapter implements ProviderAdapter {
  descriptor = GEMINI_DESCRIPTOR;

  /**
   * Dynamically fetches currently available vision-capable Gemini models for the provided API key.
   * Filters out retired models (gemini-1.5, gemini-2.0, gemini-2.5) and ranks gemini-3.6-flash first.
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

  /**
   * Health check validates API key, dynamic vision capability, and model status.
   */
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
    options?: { endpointUrl?: string; modelId?: string }
  ): Promise<VisionBookshelfResult> {
    const startTime = Date.now();

    // Select target model, migrating away from retired 2.5/2.0 models if passed
    let model = options?.modelId;
    if (!model || model.includes('2.5') || model.includes('2.0') || model.includes('1.5')) {
      const available = await this.getAvailableVisionModels(apiKey);
      model = available[0] || 'gemini-3.6-flash';
    }

    const base64Image = Buffer.from(imageBlob instanceof Blob ? await imageBlob.arrayBuffer() : imageBlob).toString('base64');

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

    const makeRequest = async (targetModel: string) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${apiKey.trim()}`;
      return fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: 'image/jpeg', data: base64Image } },
              ],
            },
          ],
          generationConfig: {
            response_mime_type: 'application/json',
            temperature: 0.1,
          },
        }),
      });
    };

    try {
      let res = await makeRequest(model);

      // Automatic 404 / Model Lifecycle Migration Fallback
      if (!res.ok) {
        const errText = await res.text();
        const isUnavailable =
          res.status === 404 ||
          errText.toLowerCase().includes('no longer available') ||
          errText.toLowerCase().includes('not_found');

        if (isUnavailable) {
          const available = await this.getAvailableVisionModels(apiKey);
          const fallbackModel = available.find((m) => m !== model) || 'gemini-3.6-flash';

          console.log(`[Gemini Auto-Migration] Model ${model} unavailable. Retrying with ${fallbackModel}...`);
          res = await makeRequest(fallbackModel);
          model = fallbackModel;

          if (!res.ok) {
            const secondErrText = await res.text();
            return {
              success: false,
              spines: [],
              modelUsed: fallbackModel,
              latencyMs: Date.now() - startTime,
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

          return {
            success: false,
            spines: [],
            modelUsed: model,
            latencyMs: Date.now() - startTime,
            error: isQuota
              ? 'Gemini Free Tier quota exhausted. Free Tier — no billing configured. Please switch to Quick Scan (Free).'
              : `Gemini API error (${res.status}): ${errText.slice(0, 200)}`,
            errorCategory: isQuota ? 'rate_limit' : isAuth ? 'auth_error' : 'api_error',
          };
        }
      }

      const data = await res.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const parsedJson = JSON.parse(rawText);
      const validated = geminiVisionResponseSchema.safeParse(parsedJson);

      if (!validated.success) {
        return {
          success: false,
          spines: [],
          modelUsed: model,
          latencyMs: Date.now() - startTime,
          error: `Structured JSON validation failed: ${validated.error.issues[0]?.message}`,
          errorCategory: 'invalid_response',
        };
      }

      const spines: VisionSpineEvidence[] = (validated.data.books || [])
        .map((b, idx) => {
          const rawTitle = (b.title || '').trim();
          const rawAuthor = (b.author || '').trim();
          const visibleList = Array.isArray(b.visible_text) ? b.visible_text : [];

          const title = rawTitle || visibleList[0] || `Book suggestion #${idx + 1}`;
          const author = rawAuthor || (visibleList.length > 1 ? visibleList[1] : '');

          const bbox = b.bounding_box
            ? {
                x: Math.max(0, Math.min(1, b.bounding_box.x)),
                y: Math.max(0, Math.min(1, b.bounding_box.y)),
                width: Math.max(0.01, Math.min(1, b.bounding_box.width || 0.1)),
                height: Math.max(0.01, Math.min(1, b.bounding_box.height || 0.8)),
              }
            : null;

          return {
            spineId: `spine-ai-${idx + 1}`,
            proposedTitle: title,
            proposedAuthor: author,
            title,
            author,
            visibleText: visibleList,
            boundingBox: bbox,
            overallConfidence: Math.min(100, Math.max(0, b.confidence || 80)),
          };
        })
        .filter((s) => Boolean(s.proposedTitle || s.proposedAuthor || (s.visibleText && s.visibleText.length > 0)));

      return {
        success: true,
        spines,
        modelUsed: model,
        latencyMs: Date.now() - startTime,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        spines: [],
        modelUsed: model,
        latencyMs: Date.now() - startTime,
        error: `Network error in Gemini call: ${msg}`,
        errorCategory: 'network_error',
      };
    }
  }
}
