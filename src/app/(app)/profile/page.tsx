'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity, AlertCircle, Check, CheckCircle2, ChevronRight, Copy, Globe, Loader2, Lock,
  Settings2, ShieldCheck, Trash2, Unlock, Upload, User,
} from 'lucide-react';
import { AppPageContainer } from '@/components/layout/app-page-container';
import { Button } from '@/components/ui/button';
import { createBrowserClient } from '@/lib/supabase/client';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { LibraryExportSection } from '@/components/profile/library-export-section';

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<Locale>('en');
  const [isPublic, setIsPublic] = useState(false);
  const [savedIsPublic, setSavedIsPublic] = useState(false);
  const [shareIdentifier, setShareIdentifier] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<'copied' | 'error' | null>(null);

  const dict = getDictionary(preferredLanguage);
  const isSharingDirty = isPublic !== savedIsPublic;
  const publicLibraryUrl = typeof window !== 'undefined' && shareIdentifier
    ? `${window.location.origin}/u/${encodeURIComponent(shareIdentifier)}`
    : '';

  useEffect(() => {
    async function loadProfile() {
      const supabase = createBrowserClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/sign-in');
        return;
      }

      setUserId(user.id);
      setEmail(user.email || '');
      const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single();
      if (profile) {
        setFullName(profile.full_name || '');
        setAvatarUrl(profile.avatar_url || '');
        const publicState = profile.is_public ?? false;
        setIsPublic(publicState);
        setSavedIsPublic(publicState);
        setShareIdentifier(profile.public_slug || profile.username || user.id);
        if (profile.preferred_language === 'tr' || profile.preferred_language === 'en') {
          setPreferredLanguage(profile.preferred_language);
        }
      } else {
        setShareIdentifier(user.id);
      }
      setLoading(false);
    }
    void loadProfile();
  }, [router]);

  const clearMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !userId) return;
    clearMessages();
    if (file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setErrorMsg(dict.profile.avatarUploadError);
      return;
    }

    setUploadingAvatar(true);
    try {
      const supabase = createBrowserClient();
      const fileExt = file.name.split('.').pop();
      const filePath = `${userId}/avatar-${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from('avatars').upload(filePath, file, { upsert: true });
      if (uploadError) {
        setErrorMsg(dict.profile.avatarUploadError);
      } else {
        const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);
        setAvatarUrl(publicUrl);
      }
    } catch {
      setErrorMsg(dict.profile.avatarUploadError);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleCopyPublicLink = async () => {
    setCopyFeedback(null);
    try {
      await navigator.clipboard.writeText(publicLibraryUrl);
      setCopyFeedback('copied');
    } catch {
      setCopyFeedback('error');
    }
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!userId) return;
    clearMessages();
    setCopyFeedback(null);
    setSaving(true);

    try {
      const supabase = createBrowserClient();
      const { error } = await supabase.from('profiles').update({
        full_name: fullName.trim(), avatar_url: avatarUrl, preferred_language: preferredLanguage,
        is_public: isPublic, updated_at: new Date().toISOString(),
      }).eq('id', userId);
      if (error) {
        setErrorMsg(dict.profile.saveError);
      } else {
        const { updateLocaleAction } = await import('@/lib/actions/locale');
        await updateLocaleAction(preferredLanguage);
        document.documentElement.lang = preferredLanguage;
        setSavedIsPublic(isPublic);
        setSuccessMsg(dict.profile.saveSuccess);
        router.refresh();
      }
    } catch {
      setErrorMsg(dict.profile.saveError);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
        <div className="flex items-center gap-3 text-sm text-content-muted">
          <Loader2 className="h-6 w-6 animate-spin text-action" aria-hidden="true" />
          <span>{dict.profile.loading}</span>
        </div>
      </div>
    );
  }

  return (
    <AppPageContainer testId="profile-page">
      <div className="space-y-1 border-b border-line pb-6">
        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-content sm:text-3xl">
          <User className="h-7 w-7 text-action" aria-hidden="true" />
          <span>{dict.profile.title}</span>
        </h1>
        <p className="text-sm text-content-muted">{dict.profile.subtitle}</p>
      </div>

      <div aria-live="polite" className="space-y-3">
        {errorMsg && (
          <div role="alert" className="flex items-start gap-3 rounded-control border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div role="status" className="flex items-start gap-3 rounded-control border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><span>{successMsg}</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSaveProfile} className="space-y-8">
        <section aria-labelledby="profile-identity-heading" className="space-y-6 rounded-panel border border-line bg-surface p-4 shadow-card sm:p-6" data-testid="profile-identity-section">
          <div className="space-y-1">
            <h2 id="profile-identity-heading" className="text-lg font-semibold text-content">{dict.profile.identityTitle}</h2>
            <p className="text-sm text-content-muted">{dict.profile.identityDescription}</p>
          </div>
          <div className="space-y-3">
            <span className="block text-sm font-semibold text-content-secondary">{dict.profile.avatarLabel}</span>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-card border border-line bg-app">
                {avatarUrl ? (
                  // Dynamic user storage hosts are intentionally left on native img; remote image configuration is out of scope.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt={dict.profile.avatarAlt} className="h-full w-full object-cover" />
                ) : <User className="h-10 w-10 text-content-muted" aria-hidden="true" />}
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line-strong bg-surface-elevated px-4 text-sm font-semibold text-content transition-colors hover:bg-slate-700">
                  {uploadingAvatar ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4 text-action" aria-hidden="true" />}
                  <span>{dict.profile.avatarUploadButton}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleAvatarUpload} disabled={uploadingAvatar || saving} className="sr-only" />
                </label>
                {avatarUrl && <Button type="button" variant="ghost" onClick={() => setAvatarUrl('')} disabled={saving} className="text-rose-300 hover:text-rose-200"><Trash2 className="h-4 w-4" aria-hidden="true" />{dict.profile.avatarRemoveButton}</Button>}
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <label htmlFor="fullName" className="block text-sm font-semibold text-content-secondary">{dict.profile.displayNameLabel}</label>
            <p id="full-name-help" className="text-xs text-content-muted">{dict.profile.displayNameDescription}</p>
            <input id="fullName" type="text" value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder={dict.profile.displayNamePlaceholder} disabled={saving} aria-describedby="full-name-help" className="min-h-11 w-full rounded-control border border-line bg-app px-4 py-3 text-sm text-content placeholder:text-content-muted disabled:opacity-50" />
          </div>
        </section>

        <section aria-labelledby="language-heading" className="space-y-4 rounded-panel border border-line bg-surface p-4 shadow-card sm:p-6" data-testid="profile-language-section">
          <div className="space-y-1">
            <h2 id="language-heading" className="flex items-center gap-2 text-lg font-semibold text-content"><Globe className="h-5 w-5 text-action" aria-hidden="true" />{dict.profile.languageLabel}</h2>
            <p className="text-sm text-content-muted">{dict.profile.languageDescription}</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(['en', 'tr'] as const).map((locale) => (
              <button key={locale} type="button" onClick={() => setPreferredLanguage(locale)} aria-pressed={preferredLanguage === locale} className={`min-h-11 rounded-control border px-4 text-sm font-semibold transition-colors ${preferredLanguage === locale ? 'border-action bg-action/10 text-action' : 'border-line bg-app text-content-secondary hover:bg-surface-elevated hover:text-content'}`}>
                {locale === 'en' ? dict.profile.languageEnglish : dict.profile.languageTurkish} ({locale.toUpperCase()})
              </button>
            ))}
          </div>
        </section>

        <section id="library-sharing" aria-labelledby="library-sharing-heading" className="scroll-mt-24 space-y-5 rounded-panel border border-line bg-surface p-4 shadow-card sm:p-6" data-testid="profile-sharing-section" data-sharing-state={savedIsPublic ? 'shared' : 'private'}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1"><h2 id="library-sharing-heading" className="text-lg font-semibold text-content">{dict.profile.sharingTitle}</h2><p className="max-w-2xl text-sm text-content-muted">{dict.profile.sharingDescription}</p></div>
            <span className={`inline-flex min-h-9 w-fit items-center gap-2 rounded-full border px-3 text-xs font-semibold ${savedIsPublic ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-line bg-app text-content-secondary'}`}>
              {savedIsPublic ? <Unlock className="h-3.5 w-3.5" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}{savedIsPublic ? dict.share.sharedStateLabel : dict.share.privateStateLabel}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button type="button" onClick={() => setIsPublic(false)} data-testid="profile-visibility-private" aria-pressed={!isPublic} className={`min-h-11 rounded-control border p-4 text-left transition-colors ${!isPublic ? 'border-line-strong bg-surface-elevated text-content' : 'border-line bg-app text-content-secondary hover:bg-surface-elevated'} ${savedIsPublic && !isPublic ? 'border-rose-500/40' : ''}`}>
              <span className="flex items-center gap-2 text-sm font-semibold"><Lock className="h-4 w-4" aria-hidden="true" />{dict.profile.visibilityPrivate}</span><span className="mt-1 block text-xs leading-relaxed text-content-muted">{dict.profile.sharingPrivateSummary}</span>
            </button>
            <button type="button" onClick={() => setIsPublic(true)} data-testid="profile-visibility-public" aria-pressed={isPublic} className={`min-h-11 rounded-control border p-4 text-left transition-colors ${isPublic ? 'border-action bg-action/10 text-action' : 'border-line bg-app text-content-secondary hover:bg-surface-elevated'}`}>
              <span className="flex items-center gap-2 text-sm font-semibold"><Unlock className="h-4 w-4" aria-hidden="true" />{dict.profile.visibilityPublic}</span><span className="mt-1 block text-xs leading-relaxed text-content-muted">{dict.profile.sharingPublicSummary}</span>
            </button>
          </div>
          {isSharingDirty && <div role="status" className={`rounded-control border p-3 text-xs leading-relaxed ${savedIsPublic && !isPublic ? 'border-rose-500/30 bg-rose-500/10 text-rose-200' : 'border-amber-500/30 bg-amber-500/10 text-amber-200'}`}>{savedIsPublic && !isPublic ? dict.profile.stopSharingNotice : dict.profile.unsavedSharingNotice}</div>}
          {savedIsPublic && publicLibraryUrl && (
            <div className="space-y-2 rounded-control border border-line bg-app p-3">
              <span className="block text-xs font-semibold text-content-muted">{dict.profile.shareLinkLabel}</span>
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                <span className="min-w-0 flex-1 break-all text-xs text-content-secondary" data-testid="profile-public-url">{publicLibraryUrl}</span>
                <Button type="button" size="sm" onClick={handleCopyPublicLink} data-testid="profile-copy-public-link">{copyFeedback === 'copied' ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}{copyFeedback === 'copied' ? dict.profile.linkCopied : dict.profile.copyShareLink}</Button>
              </div>
              <p className={`min-h-4 text-xs ${copyFeedback === 'error' ? 'text-rose-300' : 'text-emerald-300'}`} aria-live="polite">{copyFeedback === 'error' ? dict.profile.copyFailed : copyFeedback === 'copied' ? dict.profile.linkCopied : ''}</p>
            </div>
          )}
        </section>

        <section aria-labelledby="library-health-heading" className="space-y-4 rounded-panel border border-line bg-surface p-4 shadow-card sm:p-6" data-testid="profile-health-section">
          <div className="space-y-1">
            <h2 id="library-health-heading" className="flex items-center gap-2 text-lg font-semibold text-content"><Activity className="h-5 w-5 text-action" aria-hidden="true" />{dict.profile.libraryHealthTitle}</h2>
            <p className="max-w-2xl text-sm leading-relaxed text-content-muted">{dict.profile.libraryHealthDescription}</p>
          </div>
          <Link href="/library/health" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control border border-line-strong px-4 text-sm font-semibold text-content-secondary transition-colors hover:bg-surface-elevated hover:text-content sm:w-auto" data-testid="profile-library-health-link">
            {dict.profile.openLibraryHealth}<ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>

        <LibraryExportSection dict={dict} />

        <section aria-labelledby="account-security-heading" className="space-y-4 rounded-panel border border-line bg-surface p-4 shadow-card sm:p-6" data-testid="profile-security-section">
          <div className="space-y-1"><h2 id="account-security-heading" className="flex items-center gap-2 text-lg font-semibold text-content"><ShieldCheck className="h-5 w-5 text-action" aria-hidden="true" />{dict.profile.accountSecurityTitle}</h2><p className="text-sm text-content-muted">{dict.profile.accountSecurityDescription}</p></div>
          <div className="flex flex-col gap-3 rounded-control border border-line bg-app p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><span className="block text-xs font-semibold text-content-muted">{dict.profile.emailLabel}</span><span className="block break-all text-sm text-content-secondary">{email}</span></div>
            <Link href="/forgot-password" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-control border border-line-strong px-4 text-sm font-semibold text-content-secondary transition-colors hover:bg-surface-elevated hover:text-content">{dict.profile.passwordAction}</Link>
          </div>
        </section>

        <div className="flex justify-end"><Button type="submit" size="lg" disabled={saving} className="w-full sm:w-auto" data-testid="save-profile-button">{saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}{saving ? dict.profile.savingButton : dict.profile.saveButton}</Button></div>

        <details className="group rounded-panel border border-line bg-surface" data-testid="profile-advanced-section">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-content-secondary sm:px-6"><span className="flex items-center gap-2"><Settings2 className="h-4 w-4 text-content-muted" aria-hidden="true" />{dict.profile.advancedTitle}</span><ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" aria-hidden="true" /></summary>
          <div className="space-y-4 border-t border-line p-4 sm:p-6">
            <p className="text-sm text-content-muted">{dict.profile.advancedDescription}</p>
            <Link href="/profile/providers" className="flex min-h-11 items-center justify-between gap-3 rounded-control border border-line bg-app px-4 py-3 text-content-secondary transition-colors hover:bg-surface-elevated hover:text-content"><span className="min-w-0"><span className="block text-sm font-semibold">{dict.profile.providersTitle}</span><span className="block text-xs text-content-muted">{dict.profile.providersDescription}</span></span><span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-action">{dict.profile.configureProviders}<ChevronRight className="h-4 w-4" aria-hidden="true" /></span></Link>
          </div>
        </details>
      </form>
    </AppPageContainer>
  );
}
