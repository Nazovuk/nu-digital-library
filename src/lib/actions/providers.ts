'use server';

/**
 * Provider & Credentials Management Server Actions — NU Digital Library
 * Encrypts API keys at rest using dedicated PROVIDER_ENCRYPTION_KEY.
 * Never returns ciphertext, IVs, tags, or unmasked secrets to the client browser.
 * Uses service-role admin client exclusively for secret storage operations after verifying user auth.
 */

import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { encryptProviderSecret, decryptProviderSecret, maskApiKey } from '@/lib/security/encryption';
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

  const adminSupabase = createAdminClient();
  const { data, error } = await adminSupabase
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
 * Authenticates via session cookie client, then performs database upsert via service_role admin client.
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

  const adminSupabase = createAdminClient();

  // Fetch existing credential row for this authenticated user & provider if any using service_role
  const { data: existingRow } = await adminSupabase
    .from('user_provider_credentials')
    .select('encrypted_key, iv, auth_tag, key_version, masked_key')
    .eq('user_id', user.id)
    .eq('provider_id', providerId)
    .maybeSingle();

  const isNewKeyProvided = Boolean(apiKey && apiKey.trim() !== '');

  // If no new key provided and no existing credential row exists -> fail validation
  if (descriptor.requiresCredential && !isNewKeyProvided && !existingRow) {
    return { success: false, error: `${descriptor.name} requires an API key.` };
  }

  let finalEncryptedKey = existingRow?.encrypted_key || '';
  let finalIv = existingRow?.iv || '';
  let finalAuthTag = existingRow?.auth_tag || '';
  let finalKeyVersion = existingRow?.key_version || 'v1';
  let finalMaskedKey = existingRow?.masked_key || '••••••••';
  let apiKeyToTest = '';

  if (isNewKeyProvided) {
    // Encrypt new secret with dedicated PROVIDER_ENCRYPTION_KEY
    try {
      const encryptedPayload = encryptProviderSecret(apiKey!.trim());
      finalEncryptedKey = encryptedPayload.encryptedHex;
      finalIv = encryptedPayload.ivHex;
      finalAuthTag = encryptedPayload.tagHex;
      finalKeyVersion = encryptedPayload.keyVersion;
      finalMaskedKey = maskApiKey(apiKey!.trim());
      apiKeyToTest = apiKey!.trim();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { success: false, error: `Encryption failed: ${msg}` };
    }
  } else if (existingRow?.encrypted_key && existingRow?.iv && existingRow?.auth_tag) {
    // Decrypt existing secret to perform health check
    try {
      apiKeyToTest = decryptProviderSecret(
        existingRow.encrypted_key,
        existingRow.iv,
        existingRow.auth_tag,
        existingRow.key_version
      );
    } catch {
      apiKeyToTest = '';
    }
  }

  // Perform live connection test before saving
  const adapter = getProviderAdapter(providerId as ProviderId);
  let healthStatus = 'untested';

  if (adapter) {
    const health = await adapter.healthCheck(apiKeyToTest, endpointUrl, preferredModel);
    if (!health.ok) {
      return { success: false, error: `Connection failed: ${health.message}` };
    }
    healthStatus = 'connected';
  }

  // Upsert using service_role admin client with user.id forced from session
  const { error: upsertErr } = await adminSupabase.from('user_provider_credentials').upsert(
    {
      user_id: user.id,
      provider_id: providerId,
      encrypted_key: finalEncryptedKey,
      iv: finalIv,
      auth_tag: finalAuthTag,
      key_version: finalKeyVersion,
      masked_key: finalMaskedKey,
      endpoint_url: endpointUrl || null,
      preferred_model: preferredModel || descriptor.defaultModel,
      enabled_capabilities: descriptor.capabilities,
      is_active: true,
      last_health_status: healthStatus,
    },
    { onConflict: 'user_id,provider_id' }
  );

  if (upsertErr) {
    return { success: false, error: `Failed to save credential: ${upsertErr.message}` };
  }

  revalidatePath('/profile');
  return { success: true, message: `${descriptor.name} credentials saved & verified successfully.` };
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

  const adminSupabase = createAdminClient();
  const { error } = await adminSupabase
    .from('user_provider_credentials')
    .delete()
    .eq('user_id', user.id)
    .eq('provider_id', providerId);

  if (error) return { success: false, error: error.message };

  revalidatePath('/profile');
  return { success: true };
}

/**
 * Tests provider connection without persisting changes.
 */
export async function testProviderConnectionAction(
  providerId: ProviderId,
  apiKey?: string,
  endpointUrl?: string,
  modelId?: string
): Promise<{ ok: boolean; message: string }> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, message: 'Authentication required' };

  const adapter = getProviderAdapter(providerId);
  if (!adapter) return { ok: false, message: 'Unknown provider adapter' };

  let keyToTest = apiKey ? apiKey.trim() : '';

  if (!keyToTest) {
    const adminSupabase = createAdminClient();
    const { data: existing } = await adminSupabase
      .from('user_provider_credentials')
      .select('encrypted_key, iv, auth_tag, key_version')
      .eq('user_id', user.id)
      .eq('provider_id', providerId)
      .maybeSingle();

    if (existing?.encrypted_key && existing.iv && existing.auth_tag) {
      try {
        keyToTest = decryptProviderSecret(existing.encrypted_key, existing.iv, existing.auth_tag, existing.key_version);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { ok: false, message: `Failed to decrypt stored credential: ${msg}` };
      }
    }
  }

  return adapter.healthCheck(keyToTest, endpointUrl, modelId);
}

/**
 * Gets user scan preferences.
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
    maxAiRequestsPerScan: data.max_ai_requests_per_scan ?? 2,
    askBeforeSend: data.ask_before_send ?? true,
    unresolvedOnly: data.unresolved_only ?? true,
    consentGivenAt: data.consent_given_at || null,
  };
}

/**
 * Saves user scan preferences.
 */
export async function saveUserScanPreferencesAction(
  prefs: UserScanPreferences
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { success: false, error: 'Authentication required' };

  const { error } = await supabase.from('user_scan_preferences').upsert(
    {
      user_id: user.id,
      preferred_provider_id: prefs.preferredProviderId,
      preferred_model: prefs.preferredModel,
      fallback_model: prefs.fallbackModel,
      scan_mode: prefs.scanMode,
      max_ai_requests_per_scan: prefs.maxAiRequestsPerScan,
      ask_before_send: prefs.askBeforeSend,
      unresolved_only: prefs.unresolvedOnly,
      consent_given_at: prefs.consentGivenAt,
    },
    { onConflict: 'user_id' }
  );

  if (error) return { success: false, error: error.message };

  revalidatePath('/profile');
  return { success: true };
}
