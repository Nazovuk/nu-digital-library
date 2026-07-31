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
  Key,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sliders,
  HelpCircle,
  Trash2,
  RefreshCw,
  Sparkles,
  Info,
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
  const [statusMsg, setStatusMsg] = useState<{ type: 'info' | 'success' | 'error'; text: string } | null>(null);

  const dict = getDictionary(locale);
  const allDescriptors = getAllProviderDescriptors();
  const connectedProviders = allDescriptors.filter((p) => p.category === 'user_connected');

  const hasConnectedVisionProvider = connectedMetadata.some(
    (m) =>
      m.isActive &&
      m.maskedKey &&
      m.maskedKey.length > 0 &&
      (m.enabledCapabilities.includes('vision.bookshelf') || m.enabledCapabilities.includes('vision'))
  );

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
    setStatusMsg({ type: 'info', text: 'Saving credentials & testing connection...' });

    try {
      const formData = new FormData();
      formData.append('providerId', providerId);
      formData.append('apiKey', apiKeyInput);
      formData.append('endpointUrl', endpointInput);
      formData.append('preferredModel', modelInput);

      const res = await saveProviderCredentialAction(formData);

      if (res.success) {
        setStatusMsg({ type: 'success', text: res.message || 'Saved successfully.' });
        setApiKeyInput('');
        setActiveFormProvider(null);
        const updatedMeta = await getConnectedProvidersMetadataAction();
        setConnectedMetadata(updatedMeta);
      } else {
        setStatusMsg({ type: 'error', text: res.error || 'Failed to save credential.' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMsg({ type: 'error', text: `Failed to save: ${msg}` });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDisconnect = async (providerId: ProviderId) => {
    setActionLoading(`disconnect-${providerId}`);
    setStatusMsg({ type: 'info', text: 'Disconnecting provider...' });

    try {
      const res = await disconnectProviderAction(providerId);

      if (res.success) {
        setStatusMsg({ type: 'success', text: 'Provider disconnected successfully.' });
        const updatedMeta = await getConnectedProvidersMetadataAction();
        setConnectedMetadata(updatedMeta);

        const remainingActiveVision = updatedMeta.some((m) => m.isActive && m.maskedKey);
        if (!remainingActiveVision) {
          const newPrefs = { ...scanPrefs, scanMode: 'quick' as const };
          setScanPrefs(newPrefs);
          await saveUserScanPreferencesAction(newPrefs);
        }
      } else {
        setStatusMsg({ type: 'error', text: res.error || 'Failed to disconnect provider.' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMsg({ type: 'error', text: `Failed to disconnect: ${msg}` });
    } finally {
      setActionLoading(null);
    }
  };

  const handleTestConnection = async (providerId: ProviderId) => {
    setActionLoading(`test-${providerId}`);
    setStatusMsg({ type: 'info', text: 'Testing provider connection...' });

    try {
      const existingMeta = connectedMetadata.find((m) => m.providerId === providerId);
      const keyToTest = apiKeyInput || undefined;
      const urlToTest = endpointInput || existingMeta?.endpointUrl || undefined;
      const modelToTest = modelInput || existingMeta?.preferredModel || undefined;

      const res = await testProviderConnectionAction(providerId, keyToTest, urlToTest, modelToTest);

      if (res.ok) {
        setStatusMsg({ type: 'success', text: `Connection test successful: ${res.message}` });
      } else {
        setStatusMsg({ type: 'error', text: `Connection failed: ${res.message}` });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMsg({ type: 'error', text: `Connection failed: ${msg}` });
    } finally {
      setActionLoading(null);
    }
  };

  const handleSavePreferences = async (newPrefs: UserScanPreferences) => {
    setActionLoading('save-prefs');
    setStatusMsg({ type: 'info', text: 'Saving scan preferences...' });

    try {
      if (newPrefs.scanMode === 'enhanced' && !hasConnectedVisionProvider) {
        newPrefs.scanMode = 'quick';
        setStatusMsg({
          type: 'error',
          text: dict.providersSettings.enhancedDisabledNotice,
        });
        return;
      }

      const res = await saveUserScanPreferencesAction(newPrefs);

      if (res.success) {
        setScanPrefs(newPrefs);
        setStatusMsg({ type: 'success', text: 'Scan preferences saved successfully.' });
      } else {
        setStatusMsg({ type: 'error', text: res.error || 'Failed to save preferences.' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMsg({ type: 'error', text: `Failed to save preferences: ${msg}` });
    } finally {
      setActionLoading(null);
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
            className={`p-4 rounded-xl border text-sm flex items-start gap-3 transition-all ${
              statusMsg.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : statusMsg.type === 'info'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {statusMsg.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            ) : statusMsg.type === 'info' ? (
              <Info className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <div className="leading-snug">{statusMsg.text}</div>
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

        {/* Group 1: Free & Built-In Services */}
        <div className="space-y-6">
          <h2 className="text-lg font-bold text-slate-200 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span>{dict.providersSettings.freeGroupTitle}</span>
          </h2>

          {/* Subsection 1: Image Processing & Local OCR */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Image Processing & Local OCR</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {FREE_BUILTIN_PROVIDERS.filter((p) => p.acceptsImages).map((provider) => (
                <div
                  key={provider.id}
                  className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-slate-200">{provider.name}</span>
                      <span className="text-[10px] font-bold tracking-wider text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 uppercase shrink-0">
                        {dict.providersSettings.statusFree}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{provider.description}</p>
                  </div>
                  <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-800/80 font-medium">
                    {provider.pricingNotes}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Subsection 2: Metadata & Catalogue */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Metadata & Catalogue</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {FREE_BUILTIN_PROVIDERS.filter((p) => !p.acceptsImages).map((provider) => (
                <div
                  key={provider.id}
                  className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-slate-200">{provider.name}</span>
                      <span className="text-[10px] font-bold tracking-wider text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 uppercase shrink-0">
                        {dict.providersSettings.statusFree}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{provider.description}</p>
                  </div>
                  <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-800/80 font-medium">
                    {provider.pricingNotes}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Group 2: Connect Your Own Provider (BYOP) */}
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-200 flex items-center gap-2">
            <Key className="w-5 h-5 text-amber-400" />
            <span>{dict.providersSettings.connectedGroupTitle}</span>
          </h2>

          <div className="grid grid-cols-1 gap-3">
            {connectedProviders.map((provider) => {
              const meta = connectedMetadata.find((m) => m.providerId === provider.id);
              const isConnected = Boolean(meta && meta.isActive && meta.maskedKey);
              const isFormOpen = activeFormProvider === provider.id;

              const isTestable = isConnected || apiKeyInput.trim().length > 0 || endpointInput.trim().length > 0;

              return (
                <div
                  key={provider.id}
                  className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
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
                        {provider.capabilities.includes('vision.bookshelf') && (
                          <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Vision AI
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">{provider.description}</p>
                    </div>

                    {/* Primary Card Action Buttons */}
                    <div className="flex items-center gap-2 shrink-0">
                      {!isConnected ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (isFormOpen) {
                              setActiveFormProvider(null);
                            } else {
                              setActiveFormProvider(provider.id);
                              setApiKeyInput('');
                              setModelInput(meta?.preferredModel || provider.defaultModel);
                              setEndpointInput(meta?.endpointUrl || '');
                            }
                          }}
                          className="w-full sm:w-auto px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                        >
                          <Key className="w-3.5 h-3.5" />
                          <span>{dict.providersSettings.configureCardButton}</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (isFormOpen) {
                                setActiveFormProvider(null);
                              } else {
                                setActiveFormProvider(provider.id);
                                setApiKeyInput('');
                                setModelInput(meta?.preferredModel || provider.defaultModel);
                                setEndpointInput(meta?.endpointUrl || '');
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-700"
                          >
                            <Sliders className="w-3.5 h-3.5 text-amber-400" />
                            <span>{dict.providersSettings.updateCardButton}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDisconnect(provider.id)}
                            disabled={actionLoading === `disconnect-${provider.id}`}
                            className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold flex items-center gap-1.5 transition-colors border border-rose-500/20 cursor-pointer disabled:opacity-40"
                          >
                            {actionLoading === `disconnect-${provider.id}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>{dict.providersSettings.disconnectButton}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Connected Summary info */}
                  {isConnected && meta && !isFormOpen && (
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-400 flex flex-wrap gap-x-6 gap-y-1.5">
                      <div>
                        <span className="text-slate-500">API Key:</span>{' '}
                        <span className="font-mono text-slate-200 font-bold">{meta.maskedKey}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Model:</span>{' '}
                        <span className="text-slate-200 font-medium">{meta.preferredModel || provider.defaultModel}</span>
                      </div>
                      {meta.endpointUrl && (
                        <div>
                          <span className="text-slate-500">Endpoint:</span>{' '}
                          <span className="text-slate-200 font-mono">{meta.endpointUrl}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Connection / Configuration Form Panel */}
                  {isFormOpen && (
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4 pt-4">
                      {provider.requiresCredential && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">
                            API Key {isConnected && <span className="text-slate-500 font-normal">(Leave blank to keep existing connected key: {meta?.maskedKey})</span>}
                          </label>
                          <input
                            type="password"
                            value={apiKeyInput}
                            onChange={(e) => setApiKeyInput(e.target.value)}
                            placeholder={isConnected ? '••••••••••••••••' : 'Enter your API key...'}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-amber-500 font-mono"
                          />
                        </div>
                      )}

                      {provider.id === 'custom_openai' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">
                            Endpoint URL (Ollama / LocalAI HTTPS endpoint)
                          </label>
                          <input
                            type="url"
                            value={endpointInput}
                            onChange={(e) => setEndpointInput(e.target.value)}
                            placeholder="https://my-ollama-server.example.com"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-amber-500 font-mono"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Preferred Model (from Registry)
                        </label>
                        <select
                          value={modelInput}
                          onChange={(e) => setModelInput(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 text-sm focus:outline-none focus:border-amber-500"
                        >
                          {provider.availableModels.map((m) => (
                            <option key={m.modelId} value={m.modelId}>
                              {m.name} ({m.modelId})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveCredential(provider.id)}
                          disabled={actionLoading === `save-${provider.id}`}
                          className="w-full sm:flex-1 py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl transition-all text-xs flex items-center justify-center gap-2 cursor-pointer shadow disabled:opacity-50"
                        >
                          {actionLoading === `save-${provider.id}` ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Saving...</span>
                            </>
                          ) : (
                            <span>{dict.providersSettings.connectButton}</span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleTestConnection(provider.id)}
                          disabled={!isTestable || actionLoading === `test-${provider.id}`}
                          className="w-full sm:w-auto py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-xl transition-all text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700"
                        >
                          {actionLoading === `test-${provider.id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>{dict.providersSettings.testConnectionButton}</span>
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
                  <div className="text-xs text-slate-400 mt-1">Local image processing & Tesseract.js OCR run 100% on-device. Title/ISBN text queries use Internal Catalogue & Open Library. Zero paid AI requests.</div>
                </button>

                <button
                  type="button"
                  disabled={!hasConnectedVisionProvider}
                  onClick={() => {
                    if (hasConnectedVisionProvider) {
                      setScanPrefs({ ...scanPrefs, scanMode: 'enhanced' });
                    }
                  }}
                  className={`p-4 rounded-xl border text-left transition-all ${
                    !hasConnectedVisionProvider
                      ? 'opacity-50 cursor-not-allowed bg-slate-950 border-slate-800 text-slate-500'
                      : scanPrefs.scanMode === 'enhanced'
                      ? 'bg-amber-500/10 border-amber-500/50 text-amber-300 cursor-pointer'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer'
                  }`}
                >
                  <div className="font-semibold text-sm flex items-center justify-between">
                    <span>{dict.providersSettings.modeEnhanced}</span>
                    {!hasConnectedVisionProvider && (
                      <span className="text-[10px] font-bold text-amber-500/80 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                        Requires AI Provider
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">Applies connected AI strictly to unresolved spines after Quick Scan.</div>
                </button>
              </div>

              {!hasConnectedVisionProvider && (
                <div className="mt-3 text-xs font-medium text-amber-400/90 bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{dict.providersSettings.enhancedDisabledNotice}</span>
                </div>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-800/60">
              <label className={`flex items-center gap-3 ${!hasConnectedVisionProvider ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  disabled={!hasConnectedVisionProvider}
                  checked={scanPrefs.askBeforeSend}
                  onChange={(e) => setScanPrefs({ ...scanPrefs, askBeforeSend: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-700 text-amber-500 focus:ring-amber-500 bg-slate-950"
                />
                <span className="text-xs text-slate-300">{dict.providersSettings.askBeforeSendLabel}</span>
              </label>

              <label className={`flex items-center gap-3 ${!hasConnectedVisionProvider ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  disabled={!hasConnectedVisionProvider}
                  checked={scanPrefs.unresolvedOnly}
                  onChange={(e) => setScanPrefs({ ...scanPrefs, unresolvedOnly: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-700 text-amber-500 focus:ring-amber-500 bg-slate-950"
                />
                <span className="text-xs text-slate-300">{dict.providersSettings.unresolvedOnlyLabel}</span>
              </label>

              {!hasConnectedVisionProvider && (
                <p className="text-[11px] text-slate-500">{dict.providersSettings.consentDisabledNotice}</p>
              )}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleSavePreferences(scanPrefs)}
                disabled={actionLoading === 'save-prefs'}
                className="py-2.5 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs flex items-center justify-center gap-2 cursor-pointer shadow"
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
