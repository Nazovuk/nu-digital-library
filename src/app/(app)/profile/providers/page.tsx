'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/client';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import {
  FREE_BUILTIN_PROVIDERS,
  getAllProviderDescriptors,
} from '@/lib/providers/registry';
import {
  getConnectedProvidersMetadataAction,
  saveProviderCredentialAction,
  disconnectProviderAction,
  testProviderConnectionAction,
  getUserScanPreferencesAction,
  saveUserScanPreferencesAction,
  type MaskedProviderMetadata,
  type UserScanPreferences,
} from '@/lib/actions/providers';
import type { ProviderId } from '@/lib/providers/types';
import {
  Cpu,
  ShieldCheck,
  Zap,
  Key,
  Globe,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sliders,
  HelpCircle,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { AppPageContainer } from '@/components/layout/app-page-container';

export default function ProvidersSettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [locale, setLocale] = useState<Locale>('en');

  const [connectedMetadata, setConnectedMetadata] = useState<MaskedProviderMetadata[]>([]);
  const [scanPrefs, setScanPrefs] = useState<UserScanPreferences>({
    preferredProviderId: null,
    preferredModel: null,
    fallbackModel: null,
    scanMode: 'quick',
    maxAiRequestsPerScan: 2,
    askBeforeSend: true,
    unresolvedOnly: true,
    consentGivenAt: null,
  });

  const [activeFormProvider, setActiveFormProvider] = useState<ProviderId | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [endpointInput, setEndpointInput] = useState('');
  const [modelInput, setModelInput] = useState('');

  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const dict = getDictionary(locale);
  const allDescriptors = getAllProviderDescriptors();
  const connectedProviders = allDescriptors.filter((p) => p.category === 'user_connected');

  useEffect(() => {
    async function loadData() {
      const supabase = createBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push('/sign-in');
        return;
      }

      const { data: profile } = await supabase.from('profiles').select('preferred_language').eq('id', user.id).single();
      if (profile?.preferred_language === 'tr' || profile?.preferred_language === 'en') {
        setLocale(profile.preferred_language);
      }

      const [meta, prefs] = await Promise.all([
        getConnectedProvidersMetadataAction(),
        getUserScanPreferencesAction(),
      ]);

      setConnectedMetadata(meta);
      setScanPrefs(prefs);
      setLoading(false);
    }

    loadData();
  }, [router]);

  const handleSaveCredential = async (providerId: ProviderId) => {
    setActionLoading(`save-${providerId}`);
    setStatusMsg(null);

    const formData = new FormData();
    formData.append('providerId', providerId);
    formData.append('apiKey', apiKeyInput);
    formData.append('endpointUrl', endpointInput);
    formData.append('preferredModel', modelInput);

    const res = await saveProviderCredentialAction(formData);
    setActionLoading(null);

    if (res.success) {
      setStatusMsg({ type: 'success', text: res.message || 'Credential saved successfully.' });
      setApiKeyInput('');
      setActiveFormProvider(null);
      const updatedMeta = await getConnectedProvidersMetadataAction();
      setConnectedMetadata(updatedMeta);
    } else {
      setStatusMsg({ type: 'error', text: res.error || 'Failed to save credential.' });
    }
  };

  const handleDisconnect = async (providerId: ProviderId) => {
    setActionLoading(`disconnect-${providerId}`);
    setStatusMsg(null);

    const res = await disconnectProviderAction(providerId);
    setActionLoading(null);

    if (res.success) {
      setStatusMsg({ type: 'success', text: 'Provider disconnected.' });
      const updatedMeta = await getConnectedProvidersMetadataAction();
      setConnectedMetadata(updatedMeta);
    } else {
      setStatusMsg({ type: 'error', text: res.error || 'Failed to disconnect provider.' });
    }
  };

  const handleTestConnection = async (providerId: ProviderId) => {
    setActionLoading(`test-${providerId}`);
    setStatusMsg(null);

    const existingMeta = connectedMetadata.find((m) => m.providerId === providerId);
    const keyToTest = apiKeyInput || undefined;
    const urlToTest = endpointInput || existingMeta?.endpointUrl || undefined;
    const modelToTest = modelInput || existingMeta?.preferredModel || undefined;

    const res = await testProviderConnectionAction(providerId, keyToTest, urlToTest, modelToTest);
    setActionLoading(null);

    if (res.ok) {
      setStatusMsg({ type: 'success', text: `Test connection successful: ${res.message}` });
    } else {
      setStatusMsg({ type: 'error', text: `Test connection failed: ${res.message}` });
    }
  };

  const handleSavePreferences = async (newPrefs: UserScanPreferences) => {
    setActionLoading('save-prefs');
    setStatusMsg(null);

    const res = await saveUserScanPreferencesAction(newPrefs);
    setActionLoading(null);

    if (res.success) {
      setScanPrefs(newPrefs);
      setStatusMsg({ type: 'success', text: 'Scan preferences saved.' });
    } else {
      setStatusMsg({ type: 'error', text: res.error || 'Failed to save preferences.' });
    }
  };

  if (loading) {
    return (
      <AppPageContainer>
        <div className="flex items-center justify-center py-20 text-slate-400 gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
          <span className="text-sm">Loading provider settings...</span>
        </div>
      </AppPageContainer>
    );
  }

  return (
    <AppPageContainer>
      <div className="space-y-8">
        {/* Header Title */}
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <Cpu className="w-6 h-6 text-amber-400" />
            <span>{dict.providersSettings.title}</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1">{dict.providersSettings.subtitle}</p>
        </div>

        {/* Global Status Banner */}
        {statusMsg && (
          <div
            className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
              statusMsg.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {statusMsg.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <div>{statusMsg.text}</div>
          </div>
        )}

        {/* Subscription Notice Card */}
        <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 text-slate-300 space-y-2">
          <div className="flex items-center gap-2 text-amber-400 font-semibold text-sm">
            <HelpCircle className="w-4 h-4" />
            <span>{dict.providersSettings.subscriptionNoticeTitle}</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {dict.providersSettings.subscriptionNoticeBody}
          </p>
        </div>

        {/* Group 1: Free & Built-In Providers */}
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-200 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span>{dict.providersSettings.freeGroupTitle}</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {FREE_BUILTIN_PROVIDERS.map((provider) => (
              <div
                key={provider.id}
                className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-slate-200">{provider.name}</span>
                  <span className="text-[10px] font-bold tracking-wider text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 uppercase">
                    {dict.providersSettings.statusFree}
                  </span>
                </div>
                <p className="text-xs text-slate-400">{provider.description}</p>
                <div className="text-[11px] text-slate-500 pt-1 flex items-center gap-3">
                  <span>Quota: Free Public</span>
                  <span>Data: None/Public API</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Group 2: Connect Your Own Provider (BYOP) */}
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-200 flex items-center gap-2">
            <Key className="w-5 h-5 text-amber-400" />
            <span>{dict.providersSettings.connectedGroupTitle}</span>
          </h2>

          <div className="space-y-4">
            {connectedProviders.map((provider) => {
              const meta = connectedMetadata.find((m) => m.providerId === provider.id);
              const isConnected = Boolean(meta && meta.isActive);

              return (
                <div
                  key={provider.id}
                  className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-base text-slate-100">{provider.name}</h3>
                        {isConnected ? (
                          <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            {dict.providersSettings.connectedBadge}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-slate-400 bg-slate-800 px-2.5 py-0.5 rounded-full">
                            {dict.providersSettings.untestedBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{provider.description}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTestConnection(provider.id)}
                        disabled={actionLoading === `test-${provider.id}`}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {actionLoading === `test-${provider.id}` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>{dict.providersSettings.testConnectionButton}</span>
                      </button>

                      {isConnected && (
                        <button
                          type="button"
                          onClick={() => handleDisconnect(provider.id)}
                          disabled={actionLoading === `disconnect-${provider.id}`}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold flex items-center gap-1.5 transition-colors border border-rose-500/20 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{dict.providersSettings.disconnectButton}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Connected Status info */}
                  {isConnected && meta && (
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-400 flex flex-wrap gap-x-6 gap-y-2">
                      <div>
                        <span className="text-slate-500">Masked Key:</span>{' '}
                        <span className="font-mono text-slate-200">{meta.maskedKey}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Model:</span>{' '}
                        <span className="text-slate-200">{meta.preferredModel || provider.defaultModel}</span>
                      </div>
                      {meta.endpointUrl && (
                        <div>
                          <span className="text-slate-500">Endpoint:</span>{' '}
                          <span className="text-slate-200">{meta.endpointUrl}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Connection Form toggle button */}
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeFormProvider === provider.id) {
                          setActiveFormProvider(null);
                        } else {
                          setActiveFormProvider(provider.id);
                          setModelInput(meta?.preferredModel || provider.defaultModel);
                          setEndpointInput(meta?.endpointUrl || '');
                        }
                      }}
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300 underline cursor-pointer"
                    >
                      {activeFormProvider === provider.id ? 'Cancel Configuration' : isConnected ? 'Update Key / Model' : 'Connect API Key'}
                    </button>
                  </div>

                  {/* Connection Form */}
                  {activeFormProvider === provider.id && (
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4 pt-4">
                      {provider.requiresCredential && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">
                            API Key
                          </label>
                          <input
                            type="password"
                            value={apiKeyInput}
                            onChange={(e) => setApiKeyInput(e.target.value)}
                            placeholder="sk-..."
                            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-amber-500 font-mono"
                          />
                        </div>
                      )}

                      {provider.id === 'custom_openai' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">
                            Endpoint URL (Ollama / LocalAI HTTPS tunnel or endpoint)
                          </label>
                          <input
                            type="url"
                            value={endpointInput}
                            onChange={(e) => setEndpointInput(e.target.value)}
                            placeholder="https://my-ollama-tunnel.example.com"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-amber-500 font-mono"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Preferred Model
                        </label>
                        <select
                          value={modelInput}
                          onChange={(e) => setModelInput(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-amber-500"
                        >
                          {provider.availableModels.map((m) => (
                            <option key={m.modelId} value={m.modelId}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => handleSaveCredential(provider.id)}
                          disabled={actionLoading === `save-${provider.id}`}
                          className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg transition-all text-xs flex items-center justify-center gap-2 cursor-pointer"
                        >
                          {actionLoading === `save-${provider.id}` ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Saving & Testing...</span>
                            </>
                          ) : (
                            <span>{dict.providersSettings.connectButton}</span>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Group 3: Bookshelf Scan Routing & Consent Preferences */}
        <div className="space-y-4 pt-4 border-t border-slate-800/80">
          <h2 className="text-lg font-bold text-slate-200 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-amber-400" />
            <span>{dict.providersSettings.scanPreferencesTitle}</span>
          </h2>

          <div className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">Scan Mode</label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setScanPrefs({ ...scanPrefs, scanMode: 'quick' })}
                  className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                    scanPrefs.scanMode === 'quick'
                      ? 'bg-amber-500/10 border-amber-500/50 text-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="font-semibold text-sm">{dict.providersSettings.modeQuick}</div>
                  <div className="text-xs text-slate-400 mt-1">100% Free local OCR & open catalog lookup. Zero AI requests.</div>
                </button>

                <button
                  type="button"
                  onClick={() => setScanPrefs({ ...scanPrefs, scanMode: 'enhanced' })}
                  className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                    scanPrefs.scanMode === 'enhanced'
                      ? 'bg-amber-500/10 border-amber-500/50 text-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="font-semibold text-sm">{dict.providersSettings.modeEnhanced}</div>
                  <div className="text-xs text-slate-400 mt-1">Applies connected AI strictly to unresolved spines after Quick Scan.</div>
                </button>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={scanPrefs.askBeforeSend}
                  onChange={(e) => setScanPrefs({ ...scanPrefs, askBeforeSend: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-700 text-amber-500 focus:ring-amber-500 bg-slate-950"
                />
                <span className="text-xs text-slate-300">{dict.providersSettings.askBeforeSendLabel}</span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={scanPrefs.unresolvedOnly}
                  onChange={(e) => setScanPrefs({ ...scanPrefs, unresolvedOnly: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-700 text-amber-500 focus:ring-amber-500 bg-slate-950"
                />
                <span className="text-xs text-slate-300">{dict.providersSettings.unresolvedOnlyLabel}</span>
              </label>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleSavePreferences(scanPrefs)}
                disabled={actionLoading === 'save-prefs'}
                className="py-2.5 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {actionLoading === 'save-prefs' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span>{dict.providersSettings.savePreferencesButton}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppPageContainer>
  );
}
