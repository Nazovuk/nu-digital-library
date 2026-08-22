'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/client';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { User, Globe, Lock, Unlock, Upload, Trash2, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { AppPageContainer } from '@/components/layout/app-page-container';

export default function ProfilePage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [userId, setUserId] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<Locale>('en');
  const [isPublic, setIsPublic] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const dict = getDictionary(preferredLanguage);

  useEffect(() => {
    async function loadProfile() {
      const supabase = createBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push('/sign-in');
        return;
      }

      setUserId(user.id);

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profile && !error) {
        setFullName(profile.full_name || '');
        setAvatarUrl(profile.avatar_url || '');
        setIsPublic(profile.is_public ?? false);
        if (profile.preferred_language === 'tr' || profile.preferred_language === 'en') {
          setPreferredLanguage(profile.preferred_language);
        }
      }
      setLoading(false);
    }

    loadProfile();
  }, [router]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !userId) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg(dict.profile.avatarUploadError);
      return;
    }

    // Validate MIME type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!validTypes.includes(file.type)) {
      setErrorMsg(dict.profile.avatarUploadError);
      return;
    }

    setUploadingAvatar(true);
    try {
      const supabase = createBrowserClient();
      const fileExt = file.name.split('.').pop();
      const filePath = `${userId}/avatar-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true });

      if (uploadError) {
        setErrorMsg(uploadError.message || dict.profile.avatarUploadError);
      } else {
        const {
          data: { publicUrl },
        } = supabase.storage.from('avatars').getPublicUrl(filePath);

        setAvatarUrl(publicUrl);
      }
    } catch {
      setErrorMsg(dict.profile.avatarUploadError);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = () => {
    setAvatarUrl('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      const supabase = createBrowserClient();
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          avatar_url: avatarUrl,
          preferred_language: preferredLanguage,
          is_public: isPublic,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      if (error) {
        setErrorMsg(error.message || dict.profile.saveError);
      } else {
        const { updateLocaleAction } = await import('@/lib/actions/locale');
        await updateLocaleAction(preferredLanguage);
        if (typeof document !== 'undefined') {
          document.documentElement.lang = preferredLanguage;
        }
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
      <div className="flex-1 flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
      </div>
    );
  }

  return (
    <AppPageContainer testId="profile-page">
      <div className="space-y-1 border-b border-slate-800/80 pb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-3">
          <User className="w-7 h-7 text-amber-500" />
          <span>{dict.profile.title}</span>
        </h1>
        <p className="text-sm text-slate-400">{dict.profile.subtitle}</p>
      </div>

      {errorMsg && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-start gap-3 text-red-400 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 flex items-start gap-3 text-emerald-400 text-sm">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="space-y-8">
        {/* Avatar Section */}
        <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 space-y-4">
          <label className="block text-sm font-semibold text-slate-200">
            {dict.profile.avatarLabel}
          </label>
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="w-20 h-20 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center relative shadow-inner">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="Profile Avatar" className="w-full h-full object-cover" />
              ) : (
                <User className="w-10 h-10 text-slate-600" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-xs rounded-xl border border-slate-700 transition-colors">
                {uploadingAvatar ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 text-amber-500" />
                )}
                <span>{dict.profile.avatarUploadButton}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleAvatarUpload}
                  disabled={uploadingAvatar || saving}
                  className="hidden"
                />
              </label>

              {avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-slate-950 hover:bg-red-500/10 text-slate-400 hover:text-red-400 font-medium text-xs rounded-xl border border-slate-800 hover:border-red-500/30 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{dict.profile.avatarRemoveButton}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Display Name Section */}
        <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <label htmlFor="fullName" className="block text-sm font-semibold text-slate-200">
              {dict.profile.displayNameLabel}
            </label>
            <p className="text-xs text-slate-400">Your public or account display name.</p>
          </div>
          <input
            id="fullName"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={dict.profile.displayNamePlaceholder}
            disabled={saving}
            className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 transition-all text-sm disabled:opacity-50"
          />
        </div>

        {/* Language Preference Section */}
        <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <label className="block text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Globe className="w-4 h-4 text-amber-500" />
              <span>{dict.profile.languageLabel}</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setPreferredLanguage('en')}
              className={`py-3 px-4 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                preferredLanguage === 'en'
                  ? 'bg-amber-500/10 border-amber-500/50 text-amber-400 font-semibold'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {dict.profile.languageEnglish} (EN)
            </button>
            <button
              type="button"
              onClick={() => setPreferredLanguage('tr')}
              className={`py-3 px-4 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                preferredLanguage === 'tr'
                  ? 'bg-amber-500/10 border-amber-500/50 text-amber-400 font-semibold'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {dict.profile.languageTurkish} (TR)
            </button>
          </div>
        </div>

        {/* Library Visibility Section */}
        <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <label className="block text-sm font-semibold text-slate-200">
              {dict.profile.visibilityLabel}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setIsPublic(false)}
              data-testid="profile-visibility-private"
              aria-pressed={!isPublic}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                !isPublic
                  ? 'bg-amber-500/10 border-amber-500/50 text-amber-400'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Lock className="w-4 h-4" />
                <span>{dict.profile.visibilityPrivate}</span>
              </div>
              <p className="text-xs text-slate-400 mt-1">{dict.profile.visibilityPrivateDesc}</p>
            </button>

            <button
              type="button"
              onClick={() => setIsPublic(true)}
              data-testid="profile-visibility-public"
              aria-pressed={isPublic}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                isPublic
                  ? 'bg-amber-500/10 border-amber-500/50 text-amber-400'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Unlock className="w-4 h-4" />
                <span>{dict.profile.visibilityPublic}</span>
              </div>
              <p className="text-xs text-slate-400 mt-1">{dict.profile.visibilityPublicDesc}</p>
            </button>
          </div>
        </div>

        {/* Submit Action Button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="w-full py-3.5 px-6 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-bold rounded-xl transition-all shadow-lg shadow-amber-500/10 flex items-center justify-center gap-2 text-sm disabled:opacity-60 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>{dict.profile.savingButton}</span>
              </>
            ) : (
              <span>{dict.profile.saveButton}</span>
            )}
          </button>
        </div>

        {/* AI & Data Providers Settings Entrypoint */}
        <div className="pt-4 border-t border-slate-800/60 mt-6">
          <a
            href="/profile/providers"
            className="flex items-center justify-between p-4 rounded-xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white transition-all group"
          >
            <div>
              <h3 className="font-semibold text-sm text-slate-200 group-hover:text-amber-400 transition-colors">
                AI & Data Providers
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Manage built-in free providers and connect optional AI API subscriptions (BYOP).
              </p>
            </div>
            <span className="text-xs font-semibold text-amber-400 bg-amber-500/10 px-3 py-1.5 rounded-lg border border-amber-500/20">
              Configure →
            </span>
          </a>
        </div>
      </form>
    </AppPageContainer>
  );
}
