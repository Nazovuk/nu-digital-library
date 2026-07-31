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
  defaultModel: 'gemini-1.5-flash',
  availableModels: [
    {
      modelId: 'gemini-1.5-flash',
      name: 'Gemini 1.5 Flash (Fast & Low Latency)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 5,
      maxImageResolution: 3072,
      maxEstimatedTokens: 4096,
    },
    {
      modelId: 'gemini-1.5-pro',
      name: 'Gemini 1.5 Pro (Deep Vision & Complex Spines)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 10,
      maxImageResolution: 4096,
      maxEstimatedTokens: 4096,
    },
  ],
  docsUrl: 'https://aistudio.google.com/app/apikey',
  pricingNotes: 'Provider-controlled pricing. Requires Google AI Studio API key.',
  capabilities: ['vision.bookshelf'],
};

export class GeminiAdapter implements ProviderAdapter {
  descriptor = GEMINI_DESCRIPTOR;

  async healthCheck(apiKey?: string, _endpointUrl?: string, modelId?: string): Promise<{ ok: boolean; message: string }> {
    if (!apiKey || apiKey.trim() === '') {
      return { ok: false, message: 'Gemini API key is required.' };
    }
    const model = modelId || this.descriptor.defaultModel;

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}?key=${apiKey.trim()}`;
      const res = await fetch(url);
      if (!res.ok) {
        return { ok: false, message: `Gemini API key validation failed (${res.status}).` };
      }
      return { ok: true, message: `Gemini connection active (${model}).` };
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
    const model = options?.modelId || this.descriptor.defaultModel;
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
        return {
          success: false,
          spines: [],
          modelUsed: model,
          latencyMs: Date.now() - startTime,
          error: `Gemini API error (${res.status}): ${errText.slice(0, 200)}`,
          errorCategory: res.status === 400 ? 'auth_error' : 'api_error',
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
