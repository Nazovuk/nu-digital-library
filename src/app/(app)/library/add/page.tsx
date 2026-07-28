import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';
import { ArrowLeft, Barcode, Camera, Search, PenTool, ShieldCheck, BookPlus, Library } from 'lucide-react';
import { AppPageContainer } from '@/components/layout/app-page-container';

export default async function AddBookHubPage() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/sign-in');
  }

  const userLocale = await getAppLocale();
  const dict = getDictionary(userLocale);

  return (
    <AppPageContainer testId="add-book-hub">
      {/* Back Link */}
      <div>
        <Link
          href="/library"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{dict.bookDetail.backToLibrary}</span>
        </Link>
      </div>

      {/* Header */}
      <div className="space-y-1 border-b border-slate-800/80 pb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-3">
          <BookPlus className="w-7 h-7 text-amber-500" />
          <span>{dict.addHub.title}</span>
        </h1>
        <p className="text-sm text-slate-400">{dict.addHub.description}</p>
      </div>

      {/* 5 Ingestion Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* 1. BARCODE SCAN (Primary / Highlighted) */}
        <Link
          href="/library/add/barcode"
          className="group relative flex flex-col justify-between p-6 rounded-2xl border-2 border-amber-500/40 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/20 hover:border-amber-400 transition-all duration-200 shadow-xl hover:shadow-amber-500/10"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 group-hover:scale-110 transition-transform">
                <Barcode className="w-7 h-7" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-500 text-slate-950 shadow-sm">
                {dict.addHub.scanBarcodeBadge}
              </span>
            </div>
            <div>
              <h2 className="text-lg font-bold text-white group-hover:text-amber-400 transition-colors">
                {dict.addHub.scanBarcodeTitle}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed mt-1">{dict.addHub.scanBarcodeDesc}</p>
            </div>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs font-semibold text-amber-400">
            <span>Scan Now</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </Link>

        {/* 2. SCAN BOOKSHELF (Batch Ingestion) */}
        <Link
          href="/library/add/bookshelf"
          className="group relative flex flex-col justify-between p-6 rounded-2xl border border-amber-500/30 bg-slate-900/80 hover:bg-slate-900 hover:border-amber-400 transition-all duration-200 shadow-lg"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 group-hover:scale-110 transition-transform">
                <Library className="w-7 h-7" />
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                {dict.addHub.scanBookshelfBadge}
              </span>
            </div>
            <div>
              <h2 className="text-lg font-bold text-white group-hover:text-amber-400 transition-colors">
                {dict.addHub.scanBookshelfTitle}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed mt-1">{dict.addHub.scanBookshelfDesc}</p>
            </div>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs font-semibold text-amber-400">
            <span>Scan Shelf Row</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </Link>

        {/* 3. COVER SCAN */}
        <Link
          href="/library/add/cover"
          className="group relative flex flex-col justify-between p-6 rounded-2xl border border-slate-800 bg-slate-900/60 hover:bg-slate-900 hover:border-slate-700 transition-all duration-200 shadow-lg"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 group-hover:scale-110 transition-transform">
                <Camera className="w-7 h-7" />
              </div>
            </div>
            <div>
              <h2 className="text-lg font-bold text-white group-hover:text-amber-400 transition-colors">
                {dict.addHub.scanCoverTitle}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed mt-1">{dict.addHub.scanCoverDesc}</p>
            </div>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs font-semibold text-slate-400 group-hover:text-white">
            <span>Snap Photo</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </Link>

        {/* 4. SEARCH CATALOG */}
        <Link
          href="/library/add/search"
          className="group relative flex flex-col justify-between p-6 rounded-2xl border border-slate-800 bg-slate-900/60 hover:bg-slate-900 hover:border-slate-700 transition-all duration-200 shadow-lg"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 group-hover:scale-110 transition-transform">
                <Search className="w-7 h-7" />
              </div>
            </div>
            <div>
              <h2 className="text-lg font-bold text-white group-hover:text-amber-400 transition-colors">
                {dict.addHub.searchTitle}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed mt-1">{dict.addHub.searchDesc}</p>
            </div>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs font-semibold text-slate-400 group-hover:text-white">
            <span>Search Catalog</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </Link>

        {/* 5. MANUAL FALLBACK (Visually Secondary) */}
        <Link
          href="/library/add/manual"
          className="group relative flex flex-col justify-between p-6 rounded-2xl border border-slate-800/60 bg-slate-950/40 hover:bg-slate-900/60 hover:border-slate-800 transition-all duration-200 md:col-span-2"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 group-hover:scale-110 transition-transform">
                <PenTool className="w-6 h-6" />
              </div>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-800/60 text-slate-400 border border-slate-700/50">
                {dict.addHub.manualBadge}
              </span>
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-300 group-hover:text-white transition-colors">
                {dict.addHub.manualTitle}
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed mt-1">{dict.addHub.manualDesc}</p>
            </div>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-800/40 flex items-center justify-between text-xs font-medium text-slate-500 group-hover:text-slate-400">
            <span>Manual Form</span>
            <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </Link>
      </div>

      {/* Privacy Banner */}
      <div className="flex items-center gap-3 p-4 bg-slate-900/40 border border-slate-800/60 rounded-xl text-xs text-slate-400">
        <ShieldCheck className="w-5 h-5 text-emerald-400 flex-shrink-0" />
        <p>{dict.addHub.privacyNotice}</p>
      </div>
    </AppPageContainer>
  );
}
