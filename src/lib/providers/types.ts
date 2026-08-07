/**
 * Provider System Types & Capability Descriptors — NU Digital Library
 * Capability-based provider architecture supporting Free Baseline & BYOP modes.
 */

export type ProviderCapability =
  | 'vision.bookshelf'
  | 'vision.cover'
  | 'vision.page'
  | 'ocr.image'
  | 'ocr.page'
  | 'metadata.isbn'
  | 'metadata.title_author'
  | 'metadata.cover'
  | 'text.summary'
  | 'translation.text'
  | 'embeddings.matching'
  | 'chat.general'
  | 'reasoning.general';

/** Capabilities that are actively implemented and tested in NU Digital Library */
export const ACTIVE_CAPABILITIES: ProviderCapability[] = [
  'vision.bookshelf',
  'ocr.image',
  'metadata.isbn',
  'metadata.title_author',
];

export type ProviderId =
  | 'internal_catalog'
  | 'open_library'
  | 'browser_barcode'
  | 'zxing'
  | 'canvas_ocr'
  | 'tesseract_ocr'
  | 'google_books'
  | 'openai'
  | 'gemini'
  | 'anthropic'
  | 'custom_openai';

export type ProviderPreset = 'ollama' | 'lm_studio' | 'local_ai' | 'vllm';

export type ProviderCategory = 'free_builtin' | 'user_connected';

export interface ModelCapabilityDescriptor {
  modelId: string;
  name: string;
  supportsVision: boolean;
  supportsJsonSchema: boolean;
  supportsStreaming: boolean;
  maxImageCount: number;
  maxImageResolution: number;
  maxEstimatedTokens: number;
}

export interface ProviderDescriptor {
  id: ProviderId;
  name: string;
  description: string;
  category: ProviderCategory;
  requiresCredential: boolean;
  acceptsImages: boolean;
  billingType: 'free_local' | 'free_api' | 'user_billed';
  defaultModel: string;
  availableModels: ModelCapabilityDescriptor[];
  docsUrl: string;
  pricingNotes: string;
  capabilities: ProviderCapability[];
}

export interface VisionSpineEvidence {
  spineId: string;
  proposedTitle: string;
  proposedAuthor: string;
  title?: string | null;
  author?: string | null;
  visibleText?: string[] | string | null;
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  } | null;
  proposedPublisher?: string | null;
  proposedSeries?: string | null;
  proposedVolume?: string | null;
  proposedLanguage?: string | null;
  visibleIsbn?: string | null;
  overallConfidence: number; // 0-100
  fieldConfidence?: Record<string, number>;
  uncertainFields?: string[];
  editionConfidence?: number;
}

export interface RejectedItemDiagnostic {
  index: number;
  availableKeys: string[];
  rejectionReason: string;
}

export interface ParserDiagnostics {
  scanRequestId: string;
  httpStatus: number;
  finishReason?: string;
  responseTextLength: number;
  topLevelType: 'object' | 'array' | 'string' | 'null';
  topLevelKeys: string[];
  detectedArrayPath?: string;
  rawItemCount: number;
  acceptedItemCount: number;
  rejectedItems: RejectedItemDiagnostic[];
}

export interface VisionDiagnostics {
  scanRequestId: string;
  userId?: string;
  providerId: string;
  resolvedModel: string;
  imageMimeType: string;
  dataUrlLength: number;
  decodedByteSize: number;
  imageWidth?: number;
  imageHeight?: number;
  httpStatus: number;
  contentType?: string;
  finishReason?: string;
  rawResponseCharCount: number;
  hasParts: boolean;
  extractedTextCharCount: number;
  jsonParseSuccess: boolean;
  rawBooksCount: number;
  schemaValidBooksCount: number;
  serverReturnedBooksCount: number;
  clientReceivedBooksCount?: number;
  parserDiagnostics?: ParserDiagnostics;
}

export interface VisionBookshelfResult {
  success: boolean;
  spines: VisionSpineEvidence[];
  modelUsed: string;
  latencyMs: number;
  tokensUsed?: number;
  diagnostics?: VisionDiagnostics;
  error?: string;
  errorCategory?:
    | 'auth_error'
    | 'rate_limit'
    | 'network_error'
    | 'invalid_response'
    | 'model_unavailable'
    | 'model_error'
    | 'api_error'
    | 'no_provider'
    | 'unsupported_capability';
}

export type SingleCoverVisionResult = {
  isFrontCover: boolean | null;
  title: string | null;
  author: string | null;
  translator: string | null;
  publisher: string | null;
  languageHint: string | null;
  confidence: number;
};

export interface ProviderAdapter {
  descriptor: ProviderDescriptor;
  healthCheck(apiKey?: string, endpointUrl?: string, modelId?: string): Promise<{ ok: boolean; message: string }>;
  analyzeBookshelfVision?(
    imageBlob: Blob | ArrayBuffer | Uint8Array,
    apiKey: string,
    options?: { endpointUrl?: string; modelId?: string; scanRequestId?: string; imageMimeType?: string; dataUrlLength?: number }
  ): Promise<VisionBookshelfResult>;
  analyzeSingleCoverVision?(
    imageBlob: Blob | ArrayBuffer | Uint8Array,
    apiKey: string,
    options?: {
      scanRequestId?: string;
      imageMimeType?: string;
    }
  ): Promise<SingleCoverVisionResult | null>;
}
