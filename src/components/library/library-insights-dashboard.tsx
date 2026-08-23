import Link from 'next/link';
import { ArrowLeft, BarChart3, BookOpen, Star } from 'lucide-react';
import type React from 'react';
import type { Dictionary, Locale } from '@/lib/utils/i18n';
import type { LibraryInsights } from '@/lib/utils/library-insights';
import { bookStatusToneClass } from '@/lib/ui/book-status';

interface LibraryInsightsDashboardProps {
  insights: LibraryInsights;
  dict: Dictionary;
  locale: Locale;
}

const STATUS_COLORS = {
  read: 'bg-emerald-400',
  reading: 'bg-sky-400',
  want_to_read: 'bg-amber-400',
  to_buy: 'bg-violet-400',
} as const;

export function LibraryInsightsDashboard({ insights, dict, locale }: LibraryInsightsDashboardProps) {
  const statusLabels = {
    read: dict.insights.read,
    reading: dict.insights.reading,
    want_to_read: dict.insights.wantToRead,
    to_buy: dict.insights.toBuy,
  } as const;
  const numberFormatter = new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-GB');
  const hasBooks = insights.total > 0;
  const maxGrowth = Math.max(1, ...insights.booksAddedOverTime.map((point) => point.count));
  const maxRating = Math.max(1, ...insights.ratingDistribution.map((point) => point.count));
  const maxCategory = Math.max(1, ...insights.topCategories.map((item) => item.count));
  const maxGenre = Math.max(1, ...insights.topGenres.map((item) => item.count));

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-6" data-testid="library-insights-dashboard">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-panel border border-action/40 bg-action/10 text-action">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-content sm:text-3xl">{dict.insights.title}</h1>
              <p className="text-sm text-content-muted">{dict.insights.subtitle}</p>
            </div>
          </div>
        </div>
        <Link href="/library" className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-control border border-line bg-surface px-4 text-sm font-semibold text-content-secondary transition-colors hover:border-line-strong hover:bg-surface-elevated hover:text-content sm:self-auto" data-testid="insights-back-link">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {dict.insights.backToLibrary}
        </Link>
      </header>

      {hasBooks && (
        <nav className="flex min-w-0 items-center gap-2 overflow-x-auto overscroll-x-contain py-1 scrollbar-none" aria-label={dict.library.title} data-testid="insights-status-nav">
          <InsightNavLink href="/library" label={dict.library.filterAll} count={insights.total} />
          <InsightNavLink href="/library?status=read" label={dict.library.filterRead} count={insights.statusCounts.read} tone="read" />
          <InsightNavLink href="/library?status=reading" label={dict.library.filterReading} count={insights.statusCounts.reading} tone="reading" />
          <InsightNavLink href="/library?status=want_to_read" label={dict.library.filterWantToRead} count={insights.statusCounts.want_to_read} tone="want_to_read" />
          <InsightNavLink href="/library?status=to_buy" label={dict.library.filterToBuy} count={insights.statusCounts.to_buy} tone="to_buy" />
          <Link href="/library/insights" aria-current="page" data-testid="insights-current-nav-link" className="inline-flex h-11 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control border border-action bg-action/10 px-3 text-xs font-semibold text-action sm:px-4 sm:text-sm">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            {dict.insights.title}
          </Link>
        </nav>
      )}

      {!hasBooks ? (
        <section className="rounded-panel border border-line bg-surface p-8 text-center sm:p-12" data-testid="library-insights-empty-state" aria-labelledby="library-insights-empty-title">
          <BookOpen className="mx-auto h-10 w-10 text-action" aria-hidden="true" />
          <h2 id="library-insights-empty-title" className="mt-4 text-xl font-semibold text-content">{dict.insights.emptyTitle}</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-content-muted">{dict.insights.emptyDescription}</p>
          <Link href="/library/add" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-control bg-action px-4 text-sm font-semibold text-action-foreground hover:bg-action-hover" data-testid="insights-empty-add-book">
            {dict.insights.addBook}
          </Link>
        </section>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label={dict.insights.title} data-testid="insights-overview-cards">
            <MetricCard label={dict.insights.totalBooks} value={numberFormatter.format(insights.total)} icon={<BookOpen className="h-4 w-4" aria-hidden="true" />} />
            <MetricCard label={dict.insights.read} value={numberFormatter.format(insights.statusCounts.read)} />
            <MetricCard label={dict.insights.reading} value={numberFormatter.format(insights.statusCounts.reading)} />
            <MetricCard label={dict.insights.wantToRead} value={numberFormatter.format(insights.statusCounts.want_to_read)} />
            <MetricCard label={dict.insights.toBuy} value={numberFormatter.format(insights.statusCounts.to_buy)} />
            <MetricCard label={dict.insights.averageRating} value={insights.averageRating === null ? '—' : `${insights.averageRating.toFixed(1)} / 5`} detail={dict.insights.ratedBooks.replace('{count}', String(insights.ratedBooks))} icon={<Star className="h-4 w-4" aria-hidden="true" />} />
          </section>

          <section className="grid gap-4 lg:grid-cols-2" data-testid="insights-charts">
            <InsightPanel title={dict.insights.statusDistribution} testId="insights-status-distribution">
              <div className="space-y-4" role="list" aria-label={dict.insights.statusDistribution}>
                {insights.statusDistribution.map((item) => (
                  <div key={item.status} role="listitem" className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-content">{statusLabels[item.status]}</span>
                      <span className="text-content-muted">{item.count} · {item.percentage}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800" aria-hidden="true"><div className={`h-2 rounded-full ${STATUS_COLORS[item.status]}`} style={{ width: `${item.percentage}%` }} /></div>
                  </div>
                ))}
              </div>
            </InsightPanel>

            <InsightPanel title={dict.insights.booksAddedOverTime} testId="insights-growth">
              {insights.booksAddedOverTime.length > 0 ? (
                <div className="flex min-h-44 items-end gap-2 overflow-x-auto pb-1" role="list" aria-label={dict.insights.booksAddedOverTime}>
                  {insights.booksAddedOverTime.map((point) => (
                    <div key={point.label} role="listitem" className="flex min-w-12 flex-1 flex-col items-center justify-end gap-2 text-xs text-content-muted">
                      <span className="font-semibold text-content">{point.count}</span>
                      <div className="flex h-28 w-full items-end rounded-t bg-slate-800/60" aria-hidden="true"><div className="w-full rounded-t bg-action" style={{ height: `${Math.max(8, (point.count / maxGrowth) * 100)}%` }} /></div>
                      <span className="whitespace-nowrap">{point.label}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="text-sm text-content-muted">{dict.insights.emptyDescription}</p>}
            </InsightPanel>

            <InsightPanel title={dict.insights.ratingDistribution} testId="insights-rating-distribution">
              {insights.ratedBooks === 0 ? <p className="text-sm text-content-muted">{dict.insights.noRatingsYet}</p> : (
                <div className="space-y-3" role="list" aria-label={dict.insights.ratingDistribution}>
                  {insights.ratingDistribution.map((item) => <RankBar key={item.rating} label={`${item.rating} / 5`} count={item.count} max={maxRating} role="listitem" />)}
                </div>
              )}
            </InsightPanel>

            <InsightPanel title={dict.insights.topCategories} testId="insights-top-categories">
              {insights.topCategories.length === 0 ? <p className="text-sm text-content-muted">{dict.insights.noCategoriesYet}</p> : <div className="space-y-3" role="list">{insights.topCategories.map((item) => <RankBar key={item.name} label={item.name} count={item.count} max={maxCategory} role="listitem" />)}</div>}
            </InsightPanel>

            <InsightPanel title={dict.insights.topGenres} testId="insights-top-genres" className="lg:col-span-2">
              {insights.topGenres.length === 0 ? <p className="text-sm text-content-muted">{dict.insights.noGenresYet}</p> : <div className="grid gap-3 sm:grid-cols-2" role="list">{insights.topGenres.map((item) => <RankBar key={item.name} label={item.name} count={item.count} max={maxGenre} role="listitem" />)}</div>}
            </InsightPanel>
          </section>
        </>
      )}
    </div>
  );
}

function MetricCard({ label, value, detail, icon }: { label: string; value: string; detail?: string; icon?: React.ReactNode }) {
  return <article className="min-w-0 rounded-panel border border-line bg-surface p-4" data-testid="insights-metric-card"><div className="flex items-center gap-2 text-xs font-semibold text-content-muted">{icon}{label}</div><p className="mt-2 truncate text-2xl font-bold text-content">{value}</p>{detail && <p className="mt-1 truncate text-xs text-content-muted">{detail}</p>}</article>;
}

function InsightPanel({ title, children, testId, className = '' }: { title: string; children: React.ReactNode; testId: string; className?: string }) {
  return <section className={`rounded-panel border border-line bg-surface p-5 sm:p-6 ${className}`} data-testid={testId} aria-labelledby={`${testId}-title`}><h2 id={`${testId}-title`} className="mb-5 text-base font-semibold text-content">{title}</h2>{children}</section>;
}

function RankBar({ label, count, max, role }: { label: string; count: number; max: number; role?: 'listitem' }) {
  return <div role={role} className="space-y-1.5"><div className="flex items-center justify-between gap-3 text-sm"><span className="truncate text-content-secondary">{label}</span><span className="shrink-0 font-semibold text-content">{count}</span></div><div className="h-2 rounded-full bg-slate-800" aria-hidden="true"><div className="h-2 rounded-full bg-action" style={{ width: `${Math.max(count > 0 ? 8 : 0, (count / max) * 100)}%` }} /></div></div>;
}

function InsightNavLink({ href, label, count, tone }: { href: string; label: string; count: number; tone?: 'read' | 'reading' | 'want_to_read' | 'to_buy' }) {
  return <Link href={href} className={`inline-flex h-11 flex-shrink-0 items-center whitespace-nowrap rounded-control border px-3 text-xs font-semibold sm:px-4 sm:text-sm ${tone ? bookStatusToneClass(tone) : 'border-action bg-action text-action-foreground'}`}><span>{label}</span><span className="ml-1.5 text-[10px] opacity-70">{count}</span></Link>;
}
