import type { ProviderAdapter, ProviderDescriptor, VisionBookshelfResult, VisionSpineEvidence } from '../types';
import { z } from 'zod';

const openaiBookSchema = z.object({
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

const openaiVisionResponseSchema = z.object({
  books: z.array(openaiBookSchema).optional().default([]),
  spines: z.array(z.any()).optional(), // fallback for legacy responses
});

export const OPENAI_DESCRIPTOR: ProviderDescriptor = {
  id: 'openai',
  name: 'OpenAI',
  description: 'Uses your configured vision-capable model',
  category: 'user_connected',
  requiresCredential: true,
  acceptsImages: true,
  billingType: 'user_billed',
  defaultModel: 'gpt-4o-mini',
  availableModels: [
    {
      modelId: 'gpt-4o-mini',
      name: 'GPT-4o Mini (Fast & Cost-Efficient)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 5,
      maxImageResolution: 2048,
      maxEstimatedTokens: 4096,
    },
    {
      modelId: 'gpt-4o',
      name: 'GPT-4o (High-Accuracy Vision)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 10,
      maxImageResolution: 4096,
      maxEstimatedTokens: 4096,
    },
  ],
  docsUrl: 'https://platform.openai.com/api-keys',
  pricingNotes: 'Provider-controlled pricing. Requires OpenAI API billing account.',
  capabilities: ['vision.bookshelf'],
};

export class OpenAIAdapter implements ProviderAdapter {
  descriptor = OPENAI_DESCRIPTOR;

  async healthCheck(apiKey?: string, _endpointUrl?: string, modelId?: string): Promise<{ ok: boolean; message: string }> {
    if (!apiKey || apiKey.trim() === '') {
      return { ok: false, message: 'API key is required.' };
    }
    const model = modelId || this.descriptor.defaultModel;

    try {
      const res = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${apiKey.trim()}` },
      });
      if (!res.ok) {
        return { ok: false, message: `OpenAI authentication failed (${res.status}).` };
      }
      return { ok: true, message: `OpenAI connection active (${model}).` };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, message: `Network error connecting to OpenAI: ${msg}` };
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
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                {
                  type: 'image_url',
                  image_url: { url: `data:image/jpeg;base64,${base64Image}` },
                },
              ],
            },
          ],
          temperature: 0.1,
          max_tokens: 2000,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        return {
          success: false,
          spines: [],
          modelUsed: model,
          latencyMs: Date.now() - startTime,
          error: `OpenAI API error (${res.status}): ${errText.slice(0, 200)}`,
          errorCategory: res.status === 401 ? 'auth_error' : res.status === 429 ? 'rate_limit' : 'api_error',
        };
      }

      const data = await res.json();
      const rawText = data.choices?.[0]?.message?.content || '{}';
      const parsedJson = JSON.parse(rawText);
      const validated = openaiVisionResponseSchema.safeParse(parsedJson);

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

      const rawBooks: Array<{
        title?: string | null;
        author?: string | null;
        visible_text?: string[];
        bounding_box?: { x: number; y: number; width: number; height: number } | null;
        confidence?: number;
      }> = validated.data.books && validated.data.books.length > 0
        ? validated.data.books
        : (parsedJson.spines || []).map((s: Record<string, unknown>) => ({
            title: String(s.proposedTitle || s.title || ''),
            author: String(s.proposedAuthor || s.author || ''),
            visible_text: s.visibleText ? [String(s.visibleText)] : [],
            bounding_box: null,
            confidence: Number(s.overallConfidence || 80),
          }));

      const spines: VisionSpineEvidence[] = rawBooks.map((b, idx: number) => ({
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
        tokensUsed: data.usage?.total_tokens || 0,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        spines: [],
        modelUsed: model,
        latencyMs: Date.now() - startTime,
        error: `Exception in OpenAI Vision call: ${msg}`,
        errorCategory: 'network_error',
      };
    }
  }
}
