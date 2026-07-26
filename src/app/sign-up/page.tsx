'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/client';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { BookOpen, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

export default function SignUpPage() {
  const router = useRouter();

  const [locale, setLocale] = useState<Locale>('en');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState(false);
  const [loading, setLoading] = useState(false);

  const dict = getDictionary(locale);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email || !email.includes('@')) {
      setErrorMsg(dict.auth.invalidEmailError);
      return;
    }
    if (!password || password.length < 6) {
      setErrorMsg(dict.auth.shortPasswordError);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(dict.auth.passwordMismatchError);
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserClient();
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${origin}/auth/callback`,
          data: {
            preferred_language: locale,
          },
        },
      });

      if (error) {
        setErrorMsg(error.message || dict.auth.generalAuthError);
        setLoading(false);
      } else if (data.session) {
        // Immediate session granted (email confirmation disabled or auto-confirmed)
        router.push('/library');
        router.refresh();
      } else {
        // Email confirmation required
        setSuccessNotice(true);
        setLoading(false);
      }
    } catch {
      setErrorMsg(dict.auth.generalAuthError);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-6 md:p-8 selection:bg-amber-500/30">
      {/* Header */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between py-2">
        <div className="flex items-center gap-2">
          <BookOpen className="w-6 h-6 text-amber-500" />
          <span className="font-semibold text-lg tracking-tight">NU Digital Library</span>
          <span className="text-xs text-slate-500 hidden sm:inline">{dict.branding.attribution}</span>
        </div>
        <div className="flex items-center gap-1 bg-slate-900/80 p-1 rounded-lg border border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => setLocale('en')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              locale === 'en' ? 'bg-amber-500 text-slate-950 font-medium' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLocale('tr')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              locale === 'tr' ? 'bg-amber-500 text-slate-950 font-medium' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            TR
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="w-full max-w-md mx-auto my-auto py-8">
        <div className="bg-slate-900/70 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-2 text-center">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">
              {dict.auth.signUpTitle}
            </h1>
            <p className="text-sm text-slate-400">{dict.auth.signUpSubtitle}</p>
          </div>

          {successNotice ? (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 space-y-3 text-emerald-400">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>{dict.auth.verificationNoticeTitle}</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                {dict.auth.verificationNoticeMessage}
              </p>
              <div className="pt-2 text-center">
                <Link
                  href="/sign-in"
                  className="text-xs text-amber-400 hover:text-amber-300 underline font-medium"
                >
                  {dict.auth.hasAccountLink}
                </Link>
              </div>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3.5 flex items-start gap-3 text-red-400 text-sm">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSignUp} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="email" className="block text-xs font-medium text-slate-300">
                    {dict.auth.emailLabel}
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="reader@example.com"
                    disabled={loading}
                    className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 transition-all text-sm disabled:opacity-50"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="password" className="block text-xs font-medium text-slate-300">
                    {dict.auth.passwordLabel}
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={loading}
                    className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 transition-all text-sm disabled:opacity-50"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="confirmPassword" className="block text-xs font-medium text-slate-300">
                    {dict.auth.confirmPasswordLabel}
                  </label>
                  <input
                    id="confirmPassword"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={loading}
                    className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 transition-all text-sm disabled:opacity-50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-semibold rounded-xl transition-all shadow-lg shadow-amber-500/10 flex items-center justify-center gap-2 text-sm disabled:opacity-60 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{dict.auth.signUpButton}...</span>
                    </>
                  ) : (
                    <span>{dict.auth.signUpButton}</span>
                  )}
                </button>
              </form>

              <div className="pt-2 text-center border-t border-slate-800/60">
                <Link
                  href="/sign-in"
                  className="text-xs text-slate-400 hover:text-slate-200 transition-colors inline-block"
                >
                  {dict.auth.hasAccountLink}
                </Link>
              </div>
            </>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-5xl mx-auto py-2 text-center text-xs text-slate-600">
        {dict.footer.copyright}
      </footer>
    </div>
  );
}
