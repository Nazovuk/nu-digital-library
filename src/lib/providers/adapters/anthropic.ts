import type { ProviderAdapter, ProviderDescriptor, VisionBookshelfResult } from '../types';

export const ANTHROPIC_DESCRIPTOR: ProviderDescriptor = {
  id: 'anthropic',
  name: 'Anthropic Claude',
  description: 'Claude 3.5 Multimodal Vision for Complex Book Spines',
  category: 'user_connected',
  requiresCredential: true,
  acceptsImages: true,
  billingType: 'user_billed',
  defaultModel: 'claude-3-5-haiku-20241022',
  availableModels: [
    {
      modelId: 'claude-3-5-haiku-20241022',
      name: 'Claude 3.5 Haiku (Fast & Lightweight)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 5,
      maxImageResolution: 2048,
      maxEstimatedTokens: 4096,
    },
    {
      modelId: 'claude-3-5-sonnet-20241022',
      name: 'Claude 3.5 Sonnet (Advanced Vision)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 10,
      maxImageResolution: 4096,
      maxEstimatedTokens: 4096,
    },
  ],
  docsUrl: 'https://console.anthropic.com/settings/keys',
  pricingNotes: 'Provider-controlled pricing. Requires Anthropic API key.',
  capabilities: ['vision.bookshelf'],
};

export class AnthropicAdapter implements ProviderAdapter {
  descriptor = ANTHROPIC_DESCRIPTOR;

  async healthCheck(apiKey?: string, _endpointUrl?: string, _modelId?: string): Promise<{ ok: boolean; message: string }> {
    if (!apiKey || apiKey.trim() === '') {
      return { ok: false, message: 'Anthropic API key is required.' };
    }
    if (!apiKey.startsWith('sk-ant-')) {
      return { ok: false, message: 'Invalid Anthropic API key format (should start with sk-ant-).' };
    }
    return { ok: true, message: 'Anthropic key format validated.' };
  }

  async analyzeBookshelfVision(
    imageBlob: Blob | ArrayBuffer,
    apiKey: string,
    options?: { endpointUrl?: string; modelId?: string; unresolvedSpines?: Array<{ id: string; ocrTitle?: string; ocrAuthor?: string }> }
  ): Promise<VisionBookshelfResult> {
    const startTime = Date.now();
    const model = options?.modelId || this.descriptor.defaultModel;
    const base64Image = Buffer.from(imageBlob instanceof Blob ? await imageBlob.arrayBuffer() : imageBlob).toString('base64');

    const prompt = `Analyze this bookshelf image. Return strict JSON: { "spines": [{ "spineId": string, "proposedTitle": string, "proposedAuthor": string, "overallConfidence": number }] }. Target spines: ${JSON.stringify(
      options?.unresolvedSpines || []
    )}`;

    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': apiKey.trim(),
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model,
          max_tokens: 1500,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: 'image/jpeg',
                    data: base64Image,
                  },
                },
                { type: 'text', text: prompt },
              ],
            },
          ],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        return {
          success: false,
          spines: [],
          modelUsed: model,
          latencyMs: Date.now() - startTime,
          error: `Anthropic API error (${res.status}): ${errText.slice(0, 200)}`,
        };
      }

      const data = await res.json();
      const rawText = data.content?.[0]?.text || '{}';
      const jsonStart = rawText.indexOf('{');
      const jsonEnd = rawText.lastIndexOf('}');
      const cleanJson = jsonStart !== -1 && jsonEnd !== -1 ? rawText.slice(jsonStart, jsonEnd + 1) : rawText;

      const parsed = JSON.parse(cleanJson);
      const spines = Array.isArray(parsed.spines)
        ? parsed.spines.map((s: any) => ({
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
        tokensUsed: (data.usage?.input_tokens || 0) + (data.usage?.output_tokens || 0),
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        spines: [],
        modelUsed: model,
        latencyMs: Date.now() - startTime,
        error: `Exception in Anthropic Vision call: ${msg}`,
      };
    }
  }
}
