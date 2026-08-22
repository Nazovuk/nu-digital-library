import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getDictionary, type Dictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';
import { ArrowLeft, Barcode, Camera, Search, PenTool, BookPlus, Library, ArrowRight } from 'lucide-react';
import { AppPageContainer } from '@/components/layout/app-page-container';

type Method = {
  href: string;
  title: string;
  description: string;
  action: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  primary?: boolean;
};

function AddMethodCard({ method }: { method: Method }) {
  const Icon = method.icon;
  return (
    <Link
      href={method.href}
      className={`group flex min-h-44 flex-col justify-between rounded-panel border p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action sm:p-6 ${
        method.primary ? 'border-action/60 bg-surface-elevated hover:border-action' : 'border-line bg-surface hover:border-line-strong'
      }`}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span className={`flex h-11 w-11 items-center justify-center rounded-control ${method.primary ? 'bg-action text-action-foreground' : 'bg-slate-800 text-content-secondary'}`}>
            <Icon className="h-5 w-5" />
          </span>
          {method.badge && <span className="rounded-full border border-action/40 bg-action/10 px-2.5 py-1 text-xs font-semibold text-amber-300">{method.badge}</span>}
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-content">{method.title}</h2>
          <p className="text-sm leading-relaxed text-content-secondary">{method.description}</p>
        </div>
      </div>
      <span className={`mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold ${method.primary ? 'text-amber-400' : 'text-content-secondary group-hover:text-content'}`}>
        {method.action}<ArrowRight className="h-4 w-4" />
      </span>
    </Link>
  );
}

function buildMethods(dict: Dictionary): Method[] {
  return [
    { href: '/library/add/barcode', title: dict.addHub.scanBarcodeTitle, description: dict.addHub.scanBarcodeDesc, action: dict.addHub.scanBarcodeAction, icon: Barcode, badge: dict.addHub.scanBarcodeBadge, primary: true },
    { href: '/library/add/bookshelf', title: dict.addHub.scanBookshelfTitle, description: dict.addHub.scanBookshelfDesc, action: dict.addHub.scanBookshelfAction, icon: Library, badge: dict.addHub.scanBookshelfBadge, primary: true },
    { href: '/library/add/search', title: dict.addHub.searchTitle, description: dict.addHub.searchDesc, action: dict.addHub.searchAction, icon: Search },
    { href: '/library/add/cover', title: dict.addHub.scanCoverTitle, description: dict.addHub.scanCoverDesc, action: dict.addHub.scanCoverAction, icon: Camera },
    { href: '/library/add/manual', title: dict.addHub.manualTitle, description: dict.addHub.manualDesc, action: dict.addHub.manualAction, icon: PenTool },
  ];
}

export default async function AddBookHubPage() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/sign-in');

  const dict = getDictionary(await getAppLocale());
  const methods = buildMethods(dict);

  return (
    <AppPageContainer testId="add-book-hub">
      <Link href="/library" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-content-secondary hover:text-content">
        <ArrowLeft className="h-4 w-4" /><span>{dict.bookDetail.backToLibrary}</span>
      </Link>

      <header className="space-y-2 border-b border-line pb-5">
        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-content sm:text-3xl">
          <BookPlus className="h-7 w-7 text-amber-500" /><span>{dict.addHub.title}</span>
        </h1>
        <p className="max-w-2xl text-sm text-content-secondary">{dict.addHub.description}</p>
      </header>

      <section aria-labelledby="primary-methods-title" className="space-y-3">
        <h2 id="primary-methods-title" className="text-sm font-semibold text-content">{dict.addHub.primaryMethodsTitle}</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{methods.slice(0, 2).map((method) => <AddMethodCard key={method.href} method={method} />)}</div>
      </section>

      <section aria-labelledby="other-methods-title" className="space-y-3">
        <h2 id="other-methods-title" className="text-sm font-semibold text-content">{dict.addHub.otherMethodsTitle}</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{methods.slice(2).map((method) => <AddMethodCard key={method.href} method={method} />)}</div>
      </section>
    </AppPageContainer>
  );
}
