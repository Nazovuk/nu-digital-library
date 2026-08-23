import Link from 'next/link';
import { ArrowLeft, BarChart3, BookOpen, Star } from 'lucide-react';
import type React from 'react';
import type { Dictionary, Locale } from '@/lib/utils/i18n';
import type { LibraryInsights } from '@/lib/utils/library-insights';

interface LibraryInsightsDashboardProps {
  insights: LibraryInsights;
  dict: Dictionary;
  locale: Locale;
}

const STATUS_STROKE_COLORS = {
  read: '#34d399',
  reading: '#38bdf8',
  want_to_read: '#fbbf24',
  to_buy: '#a78bfa',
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
  const ringRadius = 72;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringSegments = insights.statusDistribution.reduce<Array<LibraryInsights['statusDistribution'][number] & { length: number; offset: number }>>((segments, item) => {
    const length = insights.total > 0 ? (item.count / insights.total) * ringCircumference : 0;
    const offset = segments.at(-1)?.offset ?? 0;
    const previousLength = segments.at(-1)?.length ?? 0;
    return [...segments, { ...item, length, offset: offset + previousLength }];
  }, []);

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
          <section className="grid gap-5 rounded-panel border border-line bg-surface p-5 sm:p-6 lg:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.2fr)]" aria-labelledby="insights-status-overview-title" data-testid="insights-status-overview">
            <div className="flex flex-col items-center justify-center gap-3">
              <h2 id="insights-status-overview-title" className="sr-only">{dict.insights.statusDistribution}</h2>
              <div className="relative h-56 w-56 max-w-full" data-testid="insights-status-donut">
                <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" role="img" aria-labelledby="insights-donut-title insights-donut-description">
                  <title id="insights-donut-title">{dict.insights.statusDistribution}</title>
                  <desc id="insights-donut-description">{statusLabels.read}: {insights.statusCounts.read}; {statusLabels.reading}: {insights.statusCounts.reading}; {statusLabels.want_to_read}: {insights.statusCounts.want_to_read}; {statusLabels.to_buy}: {insights.statusCounts.to_buy}</desc>
                  <circle cx="100" cy="100" r={ringRadius} fill="none" stroke="currentColor" strokeWidth="22" className="text-slate-800" />
                  {ringSegments.map((segment) => segment.length > 0 && (
                    <circle key={segment.status} cx="100" cy="100" r={ringRadius} fill="none" stroke={STATUS_STROKE_COLORS[segment.status]} strokeWidth="22" strokeDasharray={`${segment.length} ${ringCircumference - segment.length}`} strokeDashoffset={-segment.offset} />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-4xl font-bold tracking-tight text-content">{numberFormatter.format(insights.total)}</span>
                  <span className="text-xs font-semibold text-content-muted">{dict.insights.totalBooks}</span>
                </div>
              </div>
            </div>
            <div className="flex min-w-0 flex-col justify-center gap-4" data-testid="insights-status-legend" role="list" aria-label={dict.insights.statusDistribution}>
              {insights.statusDistribution.map((item) => (
                <div key={item.status} role="listitem" className="flex items-center gap-3">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: STATUS_STROKE_COLORS[item.status] }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-content">{statusLabels[item.status]}</span>
                  <span className="shrink-0 text-sm text-content-muted">{item.count} · {item.percentage}%</span>
                </div>
              ))}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3 sm:max-w-xl" aria-label={dict.insights.averageRating} data-testid="insights-rating-summary">
            <MetricCard label={dict.insights.averageRating} value={insights.averageRating === null ? '—' : `${insights.averageRating.toFixed(1)} / 5`} icon={<Star className="h-4 w-4" aria-hidden="true" />} />
            <MetricCard label={dict.insights.ratedBooks} value={dict.insights.ratedBooksSummary.replace('{rated}', String(insights.ratedBooks)).replace('{total}', String(insights.total))} />
          </section>

          <section className="grid gap-4 lg:grid-cols-2" data-testid="insights-charts">
            <InsightPanel title={dict.insights.booksAddedOverTime} testId="insights-growth" className="lg:col-span-2">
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

            <InsightPanel title={dict.insights.topGenres} testId="insights-top-genres">
              {insights.topGenres.length === 0 ? <p className="text-sm text-content-muted">{dict.insights.noGenresYet}</p> : <div className="grid gap-3 sm:grid-cols-2" role="list">{insights.topGenres.map((item) => <RankBar key={item.name} label={item.name} count={item.count} max={maxGenre} role="listitem" />)}</div>}
            </InsightPanel>
          </section>

          <p className="rounded-control border border-line/70 bg-surface/60 px-3 py-2 text-xs leading-relaxed text-content-muted" data-testid="insights-privacy-note">{dict.insights.privacyNote}</p>
        </>
      )}
      {!hasBooks && <p className="rounded-control border border-line/70 bg-surface/60 px-3 py-2 text-xs leading-relaxed text-content-muted" data-testid="insights-privacy-note">{dict.insights.privacyNote}</p>}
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
