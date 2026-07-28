import type { ProviderAdapter, ProviderDescriptor, VisionBookshelfResult } from '../types';

export const GEMINI_DESCRIPTOR: ProviderDescriptor = {
  id: 'gemini',
  name: 'Google Gemini',
  description: 'Gemini 1.5 Multimodal Vision for Bookshelf Understanding',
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
    options?: { endpointUrl?: string; modelId?: string; unresolvedSpines?: Array<{ id: string; ocrTitle?: string; ocrAuthor?: string }> }
  ): Promise<VisionBookshelfResult> {
    const startTime = Date.now();
    const model = options?.modelId || this.descriptor.defaultModel;
    const base64Image = Buffer.from(imageBlob instanceof Blob ? await imageBlob.arrayBuffer() : imageBlob).toString('base64');

    const prompt = `Analyze this bookshelf image. Return strict JSON array under "spines": [{ "spineId": string, "proposedTitle": string, "proposedAuthor": string, "overallConfidence": number }]. Target spines: ${JSON.stringify(
      options?.unresolvedSpines || []
    )}`;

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
            temperature: 0.2,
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
        };
      }

      const data = await res.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const parsed = JSON.parse(rawText);

      const spines = Array.isArray(parsed.spines)
        ? parsed.spines.map((s: Record<string, unknown>) => ({
            spineId: String(s.spineId || 'spine-1'),
            proposedTitle: String(s.proposedTitle || ''),
            proposedAuthor: String(s.proposedAuthor || ''),
            overallConfidence: Math.min(100, Math.max(0, Number(s.overallConfidence) || 50)),
          }))
        : [];

      return {
        success: true,
        spines,
        modelUsed: model,
        latencyMs: Date.now() - startTime,
        tokensUsed: data.usageMetadata?.totalTokenCount || 0,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        spines: [],
        modelUsed: model,
        latencyMs: Date.now() - startTime,
        error: `Exception in Gemini Vision call: ${msg}`,
      };
    }
  }
}
