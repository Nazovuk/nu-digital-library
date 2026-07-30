import type {
  ProviderAdapter,
  ProviderCapability,
  ProviderDescriptor,
  ProviderId,
} from './types';
import { OPENAI_DESCRIPTOR, OpenAIAdapter } from './adapters/openai';
import { GEMINI_DESCRIPTOR, GeminiAdapter } from './adapters/gemini';
import { ANTHROPIC_DESCRIPTOR, AnthropicAdapter } from './adapters/anthropic';
import { CUSTOM_OPENAI_DESCRIPTOR, CustomOpenAIAdapter } from './adapters/custom-openai';

/** Free Baseline Built-In Provider Descriptors */
export const FREE_BUILTIN_PROVIDERS: ProviderDescriptor[] = [
  {
    id: 'internal_catalog',
    name: 'Internal Catalogue',
    description: 'Local database catalog learned from previously confirmed books',
    category: 'free_builtin',
    requiresCredential: false,
    acceptsImages: false,
    billingType: 'free_local',
    defaultModel: 'internal-v1',
    availableModels: [
      {
        modelId: 'internal-v1',
        name: 'Internal Exact Search',
        supportsVision: false,
        supportsJsonSchema: false,
        supportsStreaming: false,
        maxImageCount: 0,
        maxImageResolution: 0,
        maxEstimatedTokens: 0,
      },
    ],
    docsUrl: '',
    pricingNotes: 'Usage: Unlimited Local | Privacy: Saved locally in your database',
    capabilities: ['metadata.isbn', 'metadata.title_author'],
  },
  {
    id: 'open_library',
    name: 'Open Library',
    description: 'Open-access public catalog operated by Internet Archive',
    category: 'free_builtin',
    requiresCredential: false,
    acceptsImages: false,
    billingType: 'free_api',
    defaultModel: 'openlibrary-v1',
    availableModels: [
      {
        modelId: 'openlibrary-v1',
        name: 'Open Library REST API',
        supportsVision: false,
        supportsJsonSchema: false,
        supportsStreaming: false,
        maxImageCount: 0,
        maxImageResolution: 0,
        maxEstimatedTokens: 0,
      },
    ],
    docsUrl: 'https://openlibrary.org/developers/api',
    pricingNotes: 'Usage: Free Public API | Privacy: Anonymous book title/ISBN search',
    capabilities: ['metadata.isbn', 'metadata.title_author'],
  },
  {
    id: 'browser_barcode',
    name: 'Browser Barcode Detector',
    description: 'Hardware-accelerated native barcode detector (Android / Chrome / Safari)',
    category: 'free_builtin',
    requiresCredential: false,
    acceptsImages: true,
    billingType: 'free_local',
    defaultModel: 'native-v1',
    availableModels: [
      {
        modelId: 'native-v1',
        name: 'Web Native BarcodeDetector API',
        supportsVision: true,
        supportsJsonSchema: false,
        supportsStreaming: false,
        maxImageCount: 1,
        maxImageResolution: 4096,
        maxEstimatedTokens: 0,
      },
    ],
    docsUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/BarcodeDetector',
    pricingNotes: 'Usage: Unlimited Local | Privacy: Kept 100% on-device',
    capabilities: ['ocr.image'],
  },
  {
    id: 'zxing',
    name: 'ZXing Barcode Decoder',
    description: 'Open-source 1D/2D barcode decoder fallback engine',
    category: 'free_builtin',
    requiresCredential: false,
    acceptsImages: true,
    billingType: 'free_local',
    defaultModel: 'zxing-v0.2',
    availableModels: [
      {
        modelId: 'zxing-v0.2',
        name: '@zxing/browser v0.2.1',
        supportsVision: true,
        supportsJsonSchema: false,
        supportsStreaming: false,
        maxImageCount: 1,
        maxImageResolution: 4096,
        maxEstimatedTokens: 0,
      },
    ],
    docsUrl: 'https://github.com/zxing-js/library',
    pricingNotes: 'Usage: Unlimited Local | Privacy: Kept 100% on-device (Apache 2.0)',
    capabilities: ['ocr.image'],
  },
  {
    id: 'canvas_ocr',
    name: 'Local Spine Image Processing',
    description: 'In-browser spine segmentation, cropping, rotation and image normalisation. No character recognition is performed by this component.',
    category: 'free_builtin',
    requiresCredential: false,
    acceptsImages: true,
    billingType: 'free_local',
    defaultModel: 'canvas-prep-v1',
    availableModels: [
      {
        modelId: 'canvas-prep-v1',
        name: 'Canvas Image Preprocessor & Normalizer (0°, 90°, 270°)',
        supportsVision: true,
        supportsJsonSchema: false,
        supportsStreaming: false,
        maxImageCount: 20,
        maxImageResolution: 2048,
        maxEstimatedTokens: 0,
      },
    ],
    docsUrl: '',
    pricingNotes: 'Usage: Unlimited Local | Privacy: Kept 100% on-device',
    capabilities: ['vision.bookshelf'],
  },
  {
    id: 'tesseract_ocr',
    name: 'Local OCR — Turkish & English',
    description: 'On-device Tesseract.js optical character recognition engine for Turkish and English book spines',
    category: 'free_builtin',
    requiresCredential: false,
    acceptsImages: true,
    billingType: 'free_local',
    defaultModel: 'tesseract-v6',
    availableModels: [
      {
        modelId: 'tesseract-v6',
        name: 'Tesseract.js Engine v6 (tur+eng)',
        supportsVision: true,
        supportsJsonSchema: false,
        supportsStreaming: false,
        maxImageCount: 20,
        maxImageResolution: 2048,
        maxEstimatedTokens: 0,
      },
    ],
    docsUrl: 'https://tesseract.projectnaptha.com/',
    pricingNotes: 'Usage: Unlimited Local | Privacy: Kept 100% on-device (Apache 2.0)',
    capabilities: ['ocr.image'],
  },
];

const ADAPTER_MAP: Map<ProviderId, ProviderAdapter> = new Map([
  ['openai', new OpenAIAdapter()],
  ['gemini', new GeminiAdapter()],
  ['anthropic', new AnthropicAdapter()],
  ['custom_openai', new CustomOpenAIAdapter()],
]);

export function getAllProviderDescriptors(): ProviderDescriptor[] {
  return [
    ...FREE_BUILTIN_PROVIDERS,
    OPENAI_DESCRIPTOR,
    GEMINI_DESCRIPTOR,
    ANTHROPIC_DESCRIPTOR,
    CUSTOM_OPENAI_DESCRIPTOR,
  ];
}

export function getProviderDescriptor(providerId: ProviderId): ProviderDescriptor | undefined {
  return getAllProviderDescriptors().find((p) => p.id === providerId);
}

export function getProviderAdapter(providerId: ProviderId): ProviderAdapter | undefined {
  return ADAPTER_MAP.get(providerId);
}

export function getProvidersForCapability(capability: ProviderCapability): ProviderDescriptor[] {
  return getAllProviderDescriptors().filter((p) => p.capabilities.includes(capability));
}

/**
 * Checks if a specific modelId belongs to a provider and supports the requested capability at runtime.
 */
export function isModelAvailableForCapability(
  providerId: ProviderId,
  modelId: string,
  capability: ProviderCapability
): boolean {
  const descriptor = getProviderDescriptor(providerId);
  if (!descriptor) return false;
  if (!descriptor.capabilities.includes(capability)) return false;

  const modelDesc = descriptor.availableModels.find((m) => m.modelId === modelId);
  if (!modelDesc) return true; // If user specified custom model, allow fallback validation

  if (capability.startsWith('vision.') && !modelDesc.supportsVision) {
    return false;
  }

  return true;
}
