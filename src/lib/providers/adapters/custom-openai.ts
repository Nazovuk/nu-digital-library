import type { ProviderAdapter, ProviderDescriptor, VisionBookshelfResult } from '../types';
import { validateEndpointUrl } from '@/lib/security/ssrf-guard';

export const CUSTOM_OPENAI_DESCRIPTOR: ProviderDescriptor = {
  id: 'custom_openai',
  name: 'Custom OpenAI-Compatible / Local Endpoint',
  description: 'Connect custom server or local model endpoints (Ollama, LM Studio, LocalAI, vLLM presets)',
  category: 'user_connected',
  requiresCredential: false, // Optional for local endpoints
  acceptsImages: true,
  billingType: 'user_billed',
  defaultModel: 'llama3.2-vision',
  availableModels: [
    {
      modelId: 'llama3.2-vision',
      name: 'Llama 3.2 Vision (Ollama / Local Preset)',
      supportsVision: true,
      supportsJsonSchema: true,
      supportsStreaming: true,
      maxImageCount: 3,
      maxImageResolution: 2048,
      maxEstimatedTokens: 2048,
    },
    {
      modelId: 'llava-1.6',
      name: 'LLaVA 1.6 (Local Vision Preset)',
      supportsVision: true,
      supportsJsonSchema: false,
      supportsStreaming: true,
      maxImageCount: 3,
      maxImageResolution: 2048,
      maxEstimatedTokens: 2048,
    },
  ],
  docsUrl: 'https://github.com/ollama/ollama',
  pricingNotes: 'Self-hosted or user-provided endpoint. Requires public HTTPS URL or tunnel for cloud deployments.',
  capabilities: ['vision.bookshelf'],
};

export class CustomOpenAIAdapter implements ProviderAdapter {
  descriptor = CUSTOM_OPENAI_DESCRIPTOR;

  async healthCheck(apiKey?: string, endpointUrl?: string, modelId?: string): Promise<{ ok: boolean; message: string }> {
    if (!endpointUrl || endpointUrl.trim() === '') {
      return { ok: false, message: 'Endpoint URL is required for custom OpenAI adapter.' };
    }

    const ssrf = await validateEndpointUrl(endpointUrl);
    if (!ssrf.allowed) {
      return { ok: false, message: `SSRF Validation Error: ${ssrf.reason}` };
    }

    const model = modelId || this.descriptor.defaultModel;
    const cleanUrl = endpointUrl.endsWith('/') ? endpointUrl.slice(0, -1) : endpointUrl;

    try {
      const headers: Record<string, string> = {};
      if (apiKey && apiKey.trim() !== '') {
        headers['Authorization'] = `Bearer ${apiKey.trim()}`;
      }

      const res = await fetch(`${cleanUrl}/v1/models`, { headers });
      if (!res.ok) {
        return { ok: false, message: `Custom endpoint model check failed (${res.status}).` };
      }
      return { ok: true, message: `Custom endpoint connection active (${model}).` };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, message: `Network error connecting to custom endpoint: ${msg}` };
    }
  }

  async analyzeBookshelfVision(
    imageBlob: Blob | ArrayBuffer,
    apiKey: string,
    options?: { endpointUrl?: string; modelId?: string; unresolvedSpines?: Array<{ id: string; ocrTitle?: string; ocrAuthor?: string }> }
  ): Promise<VisionBookshelfResult> {
    const startTime = Date.now();
    const model = options?.modelId || this.descriptor.defaultModel;
    const endpointUrl = options?.endpointUrl;

    if (!endpointUrl) {
      return {
        success: false,
        spines: [],
        modelUsed: model,
        latencyMs: 0,
        error: 'Endpoint URL is missing.',
      };
    }

    const ssrf = await validateEndpointUrl(endpointUrl);
    if (!ssrf.allowed) {
      return {
        success: false,
        spines: [],
        modelUsed: model,
        latencyMs: 0,
        error: `SSRF Guard blocked custom endpoint: ${ssrf.reason}`,
      };
    }

    const base64Image = Buffer.from(imageBlob instanceof Blob ? await imageBlob.arrayBuffer() : imageBlob).toString('base64');
    const cleanUrl = endpointUrl.endsWith('/') ? endpointUrl.slice(0, -1) : endpointUrl;

    const prompt = `Analyze this bookshelf image. Return strict JSON: { "spines": [{ "spineId": string, "proposedTitle": string, "proposedAuthor": string, "overallConfidence": number }] }. Target spines: ${JSON.stringify(
      options?.unresolvedSpines || []
    )}`;

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey && apiKey.trim() !== '') {
        headers['Authorization'] = `Bearer ${apiKey.trim()}`;
      }

      const res = await fetch(`${cleanUrl}/v1/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64Image}` } },
              ],
            },
          ],
          temperature: 0.2,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        return {
          success: false,
          spines: [],
          modelUsed: model,
          latencyMs: Date.now() - startTime,
          error: `Custom endpoint error (${res.status}): ${errText.slice(0, 200)}`,
        };
      }

      const data = await res.json();
      const rawText = data.choices?.[0]?.message?.content || '{}';
      const jsonStart = rawText.indexOf('{');
      const jsonEnd = rawText.lastIndexOf('}');
      const cleanJson = jsonStart !== -1 && jsonEnd !== -1 ? rawText.slice(jsonStart, jsonEnd + 1) : rawText;

      const parsed = JSON.parse(cleanJson);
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
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        spines: [],
        modelUsed: model,
        latencyMs: Date.now() - startTime,
        error: `Exception connecting to custom endpoint: ${msg}`,
      };
    }
  }
}
