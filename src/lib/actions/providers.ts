'use server';

/**
 * Provider & Credentials Management Server Actions — NU Digital Library
 * Encrypts API keys at rest using dedicated PROVIDER_ENCRYPTION_KEY.
 * Never returns ciphertext, IVs, tags, or unmasked secrets to the client browser.
 */

import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { encryptProviderSecret, maskApiKey } from '@/lib/security/encryption';
import { getProviderAdapter, getProviderDescriptor } from '@/lib/providers/registry';
import type { ProviderId } from '@/lib/providers/types';
import { z } from 'zod';

export interface MaskedProviderMetadata {
  id: string;
  providerId: ProviderId;
  maskedKey: string;
  endpointUrl: string | null;
  preferredModel: string | null;
  enabledCapabilities: string[];
  isActive: boolean;
  lastUsedAt: string | null;
  lastHealthStatus: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserScanPreferences {
  preferredProviderId: ProviderId | null;
  preferredModel: string | null;
  fallbackModel: string | null;
  scanMode: 'quick' | 'enhanced';
  maxAiRequestsPerScan: number;
  askBeforeSend: boolean;
  unresolvedOnly: boolean;
  consentGivenAt: string | null;
}

const saveCredentialSchema = z.object({
  providerId: z.enum(['openai', 'gemini', 'anthropic', 'custom_openai']),
  apiKey: z.string().optional(),
  endpointUrl: z.string().optional(),
  preferredModel: z.string().optional(),
});

/**
 * Gets safe masked metadata for user's connected providers.
 * NEVER returns ciphertext, IV, tag, or decrypted secret.
 */
export async function getConnectedProvidersMetadataAction(): Promise<MaskedProviderMetadata[]> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data, error } = await supabase
    .from('user_provider_credentials')
    .select('id, provider_id, masked_key, endpoint_url, preferred_model, enabled_capabilities, is_active, last_used_at, last_health_status, created_at, updated_at')
    .eq('user_id', user.id);

  if (error || !data) return [];

  return data.map((row: Record<string, unknown>) => ({
    id: String(row.id),
    providerId: row.provider_id as ProviderId,
    maskedKey: String(row.masked_key),
    endpointUrl: (row.endpoint_url as string) || null,
    preferredModel: (row.preferred_model as string) || null,
    enabledCapabilities: (row.enabled_capabilities as string[]) || [],
    isActive: Boolean(row.is_active),
    lastUsedAt: (row.last_used_at as string) || null,
    lastHealthStatus: (row.last_health_status as string) || null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }));
}

/**
 * Saves and encrypts a user's API key credentials.
 */
export async function saveProviderCredentialAction(
  formData: FormData
): Promise<{ success: boolean; message?: string; error?: string }> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { success: false, error: 'Authentication required' };

  const parsed = saveCredentialSchema.safeParse({
    providerId: formData.get('providerId'),
    apiKey: formData.get('apiKey') || '',
    endpointUrl: formData.get('endpointUrl') || '',
    preferredModel: formData.get('preferredModel') || '',
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Invalid input' };
  }

  const { providerId, apiKey, endpointUrl, preferredModel } = parsed.data;
  const descriptor = getProviderDescriptor(providerId as ProviderId);

  if (!descriptor) return { success: false, error: 'Unknown provider' };

  if (descriptor.requiresCredential && (!apiKey || apiKey.trim() === '')) {
    return { success: false, error: `${descriptor.name} requires an API key.` };
  }

  // Perform live connection test before saving
  const adapter = getProviderAdapter(providerId as ProviderId);
  let healthStatus = 'untested';

  if (adapter) {
    const health = await adapter.healthCheck(apiKey, endpointUrl, preferredModel);
    if (!health.ok) {
      return { success: false, error: `Connection check failed: ${health.message}` };
    }
    healthStatus = 'connected';
  }

  // Encrypt secret with dedicated PROVIDER_ENCRYPTION_KEY
  let encryptedPayload = {
    encryptedHex: '',
    ivHex: '',
    tagHex: '',
    keyVersion: 'v1',
  };

  if (apiKey && apiKey.trim() !== '') {
    try {
      encryptedPayload = encryptProviderSecret(apiKey.trim());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { success: false, error: `Encryption failed: ${msg}` };
    }
  }

  const maskedKey = apiKey ? maskApiKey(apiKey.trim()) : '••••••••';

  const { error: upsertErr } = await supabase.from('user_provider_credentials').upsert(
    {
      user_id: user.id,
      provider_id: providerId,
      encrypted_key: encryptedPayload.encryptedHex,
      iv: encryptedPayload.ivHex,
      auth_tag: encryptedPayload.tagHex,
      key_version: encryptedPayload.keyVersion,
      masked_key: maskedKey,
      endpoint_url: endpointUrl || null,
      preferred_model: preferredModel || descriptor.defaultModel,
      enabled_capabilities: descriptor.capabilities,
      is_active: true,
      last_health_status: healthStatus,
    },
    { onConflict: 'user_id,provider_id' }
  );

  if (upsertErr) {
    return { success: false, error: `Database error: ${upsertErr.message}` };
  }

  revalidatePath('/profile');
  return { success: true, message: `${descriptor.name} connected successfully.` };
}

/**
 * Disconnects and deletes a provider credential for the authenticated user.
 */
export async function disconnectProviderAction(providerId: ProviderId): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { success: false, error: 'Authentication required' };

  const { error } = await supabase
    .from('user_provider_credentials')
    .delete()
    .eq('user_id', user.id)
    .eq('provider_id', providerId);

  if (error) return { success: false, error: error.message };

  revalidatePath('/profile');
  return { success: true };
}

/**
 * Tests provider connection without persisting credentials.
 */
export async function testProviderConnectionAction(
  providerId: ProviderId,
  apiKey?: string,
  endpointUrl?: string,
  modelId?: string
): Promise<{ ok: boolean; message: string }> {
  const adapter = getProviderAdapter(providerId);
  if (!adapter) {
    return { ok: false, message: 'Provider adapter not found.' };
  }

  return await adapter.healthCheck(apiKey, endpointUrl, modelId);
}

/**
 * Retrieves the user's scan routing preferences.
 */
export async function getUserScanPreferencesAction(): Promise<UserScanPreferences> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const defaultPrefs: UserScanPreferences = {
    preferredProviderId: null,
    preferredModel: null,
    fallbackModel: null,
    scanMode: 'quick',
    maxAiRequestsPerScan: 2,
    askBeforeSend: true,
    unresolvedOnly: true,
    consentGivenAt: null,
  };

  if (!user) return defaultPrefs;

  const { data } = await supabase
    .from('user_scan_preferences')
    .select('preferred_provider_id, preferred_model, fallback_model, scan_mode, max_ai_requests_per_scan, ask_before_send, unresolved_only, consent_given_at')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!data) return defaultPrefs;

  return {
    preferredProviderId: (data.preferred_provider_id as ProviderId) || null,
    preferredModel: data.preferred_model || null,
    fallbackModel: data.fallback_model || null,
    scanMode: (data.scan_mode as 'quick' | 'enhanced') || 'quick',
    maxAiRequestsPerScan: data.max_ai_requests_per_scan || 2,
    askBeforeSend: data.ask_before_send ?? true,
    unresolvedOnly: data.unresolved_only ?? true,
    consentGivenAt: data.consent_given_at || null,
  };
}

/**
 * Saves the user's scan routing preferences.
 */
export async function saveUserScanPreferencesAction(
  prefs: Partial<UserScanPreferences>
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { success: false, error: 'Authentication required' };

  const { error } = await supabase.from('user_scan_preferences').upsert({
    user_id: user.id,
    preferred_provider_id: prefs.preferredProviderId || null,
    preferred_model: prefs.preferredModel || null,
    fallback_model: prefs.fallbackModel || null,
    scan_mode: prefs.scanMode || 'quick',
    max_ai_requests_per_scan: prefs.maxAiRequestsPerScan ?? 2,
    ask_before_send: prefs.askBeforeSend ?? true,
    unresolved_only: prefs.unresolvedOnly ?? true,
    consent_given_at: prefs.consentGivenAt || null,
  });

  if (error) return { success: false, error: error.message };

  revalidatePath('/profile');
  return { success: true };
}
