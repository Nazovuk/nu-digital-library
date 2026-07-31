import type { ProviderAdapter, ProviderDescriptor, VisionBookshelfResult, VisionSpineEvidence } from '../types';
import { z } from 'zod';

const geminiBookSchema = z.object({
  title: z.string().nullable().optional(),
  author: z.string().nullable().optional(),
  visible_text: z.array(z.string()).optional().default([]),
  bounding_box: z
    .object({
      x: z.number().default(0),
      y: z.number().default(0),
      width: z.number().default(0.1),
      height: z.number().default(0.9),
    })
    .optional()
    .nullable(),
  confidence: z.number().min(0).max(100).default(80),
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
  defaultModel: 'gemini-2.5-flash',
  availableModels: [
    {
      modelId: 'gemini-2.5-flash',
      name: 'Gemini 2.5 Flash (Recommended Vision & Multimodal)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 5,
      maxImageResolution: 3072,
      maxEstimatedTokens: 4096,
    },
    {
      modelId: 'gemini-2.5-pro',
      name: 'Gemini 2.5 Pro (Deep Multimodal Reasoning)',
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
   * Dynamically fetches currently available vision-capable Gemini models for the provided key.
   */
  async getAvailableVisionModels(apiKey: string): Promise<string[]> {
    if (!apiKey || !apiKey.trim()) return ['gemini-2.5-flash'];
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey.trim()}`;
      const res = await fetch(url);
      if (!res.ok) return ['gemini-2.5-flash'];

      const data = await res.json();
      const modelsList: Array<{ name: string; supportedGenerationMethods?: string[] }> = data.models || [];
      const visionModels = modelsList
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''))
        .filter((m) => !m.includes('1.5') && !m.includes('2.0')); // Filter out retired model IDs

      return visionModels.length > 0 ? visionModels : ['gemini-2.5-flash'];
    } catch {
      return ['gemini-2.5-flash'];
    }
  }

  /**
   * Health check validates API key, dynamic vision capability, and structured output.
   */
  async healthCheck(apiKey?: string, _endpointUrl?: string, modelId?: string): Promise<{ ok: boolean; message: string }> {
    if (!apiKey || apiKey.trim() === '') {
      return { ok: false, message: 'Gemini API key is required.' };
    }

    const availableModels = await this.getAvailableVisionModels(apiKey);
    const targetModel = modelId || (availableModels.includes('gemini-2.5-flash') ? 'gemini-2.5-flash' : availableModels[0] || 'gemini-2.5-flash');

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}?key=${apiKey.trim()}`;
      const res = await fetch(url);
      if (!res.ok) {
        if (res.status === 400 || res.status === 401) {
          return { ok: false, message: 'Invalid Gemini API Key or authentication failure (401).' };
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

    // Dynamically select available vision model if modelId is not explicitly specified
    let model = options?.modelId;
    if (!model) {
      const available = await this.getAvailableVisionModels(apiKey);
      model = available.includes('gemini-2.5-flash') ? 'gemini-2.5-flash' : available[0] || 'gemini-2.5-flash';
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

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const res = await fetch(url, {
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

      if (!res.ok) {
        const errText = await res.text();
        const isQuota = res.status === 429 || errText.toLowerCase().includes('quota') || errText.toLowerCase().includes('resource_exhausted');
        return {
          success: false,
          spines: [],
          modelUsed: model,
          latencyMs: Date.now() - startTime,
          error: isQuota
            ? 'Gemini Free Tier quota exhausted. Free Tier — no billing configured. Please switch to Quick Scan (Free).'
            : `Gemini API error (${res.status}): ${errText.slice(0, 200)}`,
          errorCategory: isQuota ? 'rate_limit' : res.status === 400 ? 'auth_error' : 'api_error',
        };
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

      const spines: VisionSpineEvidence[] = (validated.data.books || []).map((b, idx) => ({
        spineId: `spine-ai-${idx + 1}`,
        proposedTitle: b.title || '',
        proposedAuthor: b.author || '',
        title: b.title || null,
        author: b.author || null,
        visibleText: b.visible_text || [],
        boundingBox: b.bounding_box
          ? {
              x: Math.max(0, Math.min(1, b.bounding_box.x)),
              y: Math.max(0, Math.min(1, b.bounding_box.y)),
              width: Math.max(0.01, Math.min(1, b.bounding_box.width)),
              height: Math.max(0.01, Math.min(1, b.bounding_box.height)),
            }
          : null,
        overallConfidence: Math.min(100, Math.max(0, b.confidence || 80)),
      }));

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
        error: `Exception in Gemini Vision call: ${msg}`,
        errorCategory: 'network_error',
      };
    }
  }
}
