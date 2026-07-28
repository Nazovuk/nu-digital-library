import type { ProviderAdapter, ProviderDescriptor, VisionBookshelfResult, VisionSpineEvidence } from '../types';
import { z } from 'zod';

const openaiSpineSchema = z.object({
  spineId: z.string(),
  proposedTitle: z.string(),
  proposedAuthor: z.string(),
  proposedPublisher: z.string().nullable().optional(),
  proposedSeries: z.string().nullable().optional(),
  proposedVolume: z.string().nullable().optional(),
  proposedLanguage: z.string().nullable().optional(),
  visibleIsbn: z.string().nullable().optional(),
  visibleText: z.string().nullable().optional(),
  overallConfidence: z.number().min(0).max(100),
  uncertainFields: z.array(z.string()).optional(),
});

const openaiVisionResponseSchema = z.object({
  spines: z.array(openaiSpineSchema),
});

export const OPENAI_DESCRIPTOR: ProviderDescriptor = {
  id: 'openai',
  name: 'OpenAI',
  description: 'GPT-4o Vision & Multimodal Bookshelf Spine Analysis',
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
    options?: { endpointUrl?: string; modelId?: string; unresolvedSpines?: Array<{ id: string; ocrTitle?: string; ocrAuthor?: string }> }
  ): Promise<VisionBookshelfResult> {
    const startTime = Date.now();
    const model = options?.modelId || this.descriptor.defaultModel;
    const base64Image = Buffer.from(imageBlob instanceof Blob ? await imageBlob.arrayBuffer() : imageBlob).toString('base64');

    const prompt = `Analyze this bookshelf photograph. For each visible book spine (or specified spine regions: ${JSON.stringify(
      options?.unresolvedSpines || []
    )}), return a JSON object with:
    spines: [{ spineId: string, proposedTitle: string, proposedAuthor: string, proposedPublisher?: string, visibleIsbn?: string, visibleText?: string, overallConfidence: number (0-100) }].
    Return ONLY JSON conforming to the schema. Do NOT invent edition-specific ISBNs if not clearly printed.`;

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
          temperature: 0.2,
          max_tokens: 1500,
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
        };
      }

      const spines: VisionSpineEvidence[] = validated.data.spines.map((s) => ({
        spineId: s.spineId,
        proposedTitle: s.proposedTitle,
        proposedAuthor: s.proposedAuthor,
        proposedPublisher: s.proposedPublisher || null,
        proposedSeries: s.proposedSeries || null,
        proposedVolume: s.proposedVolume || null,
        proposedLanguage: s.proposedLanguage || null,
        visibleIsbn: s.visibleIsbn || null,
        visibleText: s.visibleText || null,
        overallConfidence: Math.min(100, Math.max(0, s.overallConfidence)),
        uncertainFields: s.uncertainFields || [],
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
      };
    }
  }
}
