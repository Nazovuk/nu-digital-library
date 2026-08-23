'use client';

import Link from 'next/link';
import { Activity, ArrowLeft, CheckCircle2, ChevronRight, CircleAlert, Layers3, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import type React from 'react';
import type { Dictionary } from '@/lib/utils/i18n';
import type { LibraryHealthResult } from '@/lib/queries/library-health';
import type { LibraryHealthFinding, LibraryHealthKind } from '@/lib/utils/library-health';

interface LibraryHealthDashboardProps {
  result: LibraryHealthResult;
  dict: Dictionary;
}

type HealthFilter = 'all' | 'duplicates' | 'editions' | 'metadata';

const filterKinds: Record<Exclude<HealthFilter, 'all'>, LibraryHealthKind[]> = {
  duplicates: ['exact_duplicate', 'possible_duplicate'],
  editions: ['multiple_editions'],
  metadata: ['metadata'],
};

export function LibraryHealthDashboard({ result, dict }: LibraryHealthDashboardProps) {
  const [filter, setFilter] = useState<HealthFilter>('all');
  const reviewCount = result.findings.filter((finding) => finding.severity === 'review').length;
  const possibleDuplicateCount = result.findings.filter((finding) => finding.kind === 'possible_duplicate' || finding.kind === 'exact_duplicate').length;
  const editionCount = result.findings.filter((finding) => finding.kind === 'multiple_editions').length;
  const visibleFindings = useMemo(() => filter === 'all' ? result.findings : result.findings.filter((finding) => filterKinds[filter].includes(finding.kind)), [filter, result.findings]);
  const hasFindings = result.findings.length > 0;

  return (
    <div className="mx-auto w-full max-w-[1180px] space-y-6" data-testid="library-health-dashboard">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-panel border border-action/40 bg-action/10 text-action"><ShieldCheck className="h-5 w-5" aria-hidden="true" /></div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-content sm:text-3xl">{dict.health.title}</h1>
              <p className="text-sm text-content-muted">{dict.health.subtitle}</p>
            </div>
          </div>
        </div>
        <Link href="/library" className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-control border border-line bg-surface px-4 text-sm font-semibold text-content-secondary hover:border-line-strong hover:bg-surface-elevated hover:text-content sm:self-auto" data-testid="health-back-link"><ArrowLeft className="h-4 w-4" aria-hidden="true" />{dict.health.backToLibrary}</Link>
      </header>

      <section className={`grid gap-3 sm:grid-cols-3 ${hasFindings ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`} aria-label={dict.health.title} data-testid="health-summary">
        <SummaryCard icon={<Activity className="h-4 w-4" aria-hidden="true" />} label={dict.health.scannedBooks.replace('{count}', String(result.scannedEntries))} />
        {hasFindings && <SummaryCard icon={<CircleAlert className="h-4 w-4" aria-hidden="true" />} label={dict.health.itemsToReview.replace('{count}', String(reviewCount))} emphasis={reviewCount > 0} />}
        <SummaryCard icon={<Layers3 className="h-4 w-4" aria-hidden="true" />} label={dict.health.possibleDuplicates.replace('{count}', String(possibleDuplicateCount))} />
        <SummaryCard icon={<Layers3 className="h-4 w-4" aria-hidden="true" />} label={dict.health.editionDecisions.replace('{count}', String(editionCount))} />
      </section>

      <p className="rounded-control border border-line/70 bg-surface/60 px-3 py-2 text-xs leading-relaxed text-content-muted" data-testid="health-safety-note">{dict.health.noAutomaticCleanup} {dict.health.ownerOnlyNote}</p>

      {!hasFindings ? (
        <section className="rounded-panel border border-line bg-surface p-8 text-center sm:p-12" data-testid="health-healthy-state">
          <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-400" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-semibold text-content">{dict.health.healthyTitle}</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-content-muted">{dict.health.healthyDescription}</p>
        </section>
      ) : (
        <>
          <div className="flex min-w-0 gap-2 overflow-x-auto" role="tablist" aria-label={dict.health.title} data-testid="health-filters">
            {(['all', 'duplicates', 'editions', 'metadata'] as HealthFilter[]).map((key) => {
              const labels: Record<HealthFilter, string> = { all: dict.health.all, duplicates: dict.health.duplicates, editions: dict.health.editions, metadata: dict.health.metadata };
              return <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)} className={`inline-flex min-h-11 shrink-0 items-center rounded-control border px-3 text-sm font-semibold ${filter === key ? 'border-action bg-action/10 text-action' : 'border-line bg-surface text-content-secondary hover:border-line-strong hover:text-content'}`} data-testid={`health-filter-${key}`}>{labels[key]}</button>;
            })}
          </div>

          {visibleFindings.length === 0 ? <p className="rounded-panel border border-line bg-surface p-6 text-sm text-content-muted" data-testid="health-no-filter-results">{dict.health.noHealthFindings}</p> : (
            <div className="grid gap-4 lg:grid-cols-2" data-testid="health-findings">
              {visibleFindings.map((finding) => <HealthFindingCard key={finding.id} finding={finding} dict={dict} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SummaryCard({ icon, label, emphasis = false }: { icon: React.ReactNode; label: string; emphasis?: boolean }) {
  return <article className={`rounded-panel border bg-surface p-4 ${emphasis ? 'border-action/50' : 'border-line'}`} data-testid="health-summary-card"><div className="flex items-center gap-2 text-xs font-semibold text-content-muted">{icon}<span>{label}</span></div></article>;
}

function HealthFindingCard({ finding, dict }: { finding: LibraryHealthFinding; dict: Dictionary }) {
  const title = finding.kind === 'exact_duplicate' ? dict.health.exactDuplicate : finding.kind === 'possible_duplicate' ? dict.health.possibleDuplicate : finding.kind === 'multiple_editions' ? dict.health.multipleEditions : dict.health.metadataNeedsReview;
  const description = finding.kind === 'exact_duplicate' ? dict.health.exactDuplicateDescription : finding.kind === 'possible_duplicate' ? dict.health.possibleDuplicateDescription : finding.kind === 'multiple_editions' ? dict.health.multipleEditionsDescription : dict.health.metadataNeedsReviewDescription;
  const actionLabel = finding.action === 'view_editions' ? dict.health.viewEditions : finding.kind === 'metadata' ? dict.health.reviewBook : dict.health.review;
  const href = `/library/${finding.entryIds[0]}${finding.kind === 'metadata' ? '?focus=metadata' : ''}`;
  const issueLabels = {
    cover: dict.health.coverIssue,
    subtitle: dict.health.subtitleIssue,
    description: dict.health.descriptionIssue,
    publisher: dict.health.publisherIssue,
    year: dict.health.yearIssue,
    language: dict.health.languageIssue,
    isbn: dict.health.isbnIssue,
    genre: dict.health.genreIssue,
    author: dict.health.authorIssue,
  } as const;
  return <article className="min-w-0 rounded-panel border border-line bg-surface p-5" data-testid={`health-finding-${finding.kind}`}>
    <div className="flex min-w-0 items-start justify-between gap-3">
      <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-content-muted">{finding.severity === 'review' ? dict.health.review : dict.health.differentEditions}</p><h2 className="mt-1 break-words text-lg font-semibold text-content">{title}</h2></div>
      {finding.kind === 'multiple_editions' ? <Layers3 className="h-5 w-5 shrink-0 text-action" aria-hidden="true" /> : <CircleAlert className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />}
    </div>
    <p className="mt-3 text-sm leading-relaxed text-content-secondary">{description}</p>
    {finding.entryTitles && finding.entryTitles.length > 0 && <ul className="mt-3 space-y-1 text-sm text-content" aria-label={dict.health.title}>{finding.entryTitles.map((entryTitle, index) => <li key={`${entryTitle}-${index}`} className="break-words">{entryTitle}</li>)}</ul>}
    {finding.metadataIssues && finding.metadataIssues.length > 0 && <div className="mt-3 space-y-1 text-xs text-content-muted"><p>{finding.metadataIssues.map((issue) => issueLabels[issue]).join(' · ')}</p>{finding.metadataEnrichableIssues && finding.metadataEnrichableIssues.length > 0 && <p>{dict.health.someFieldsRecoverable}</p>}</div>}
    <Link href={href} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-control border border-line px-3 text-sm font-semibold text-content-secondary hover:border-action hover:text-action" data-testid="health-finding-action">{actionLabel}<ChevronRight className="h-4 w-4" aria-hidden="true" /></Link>
  </article>;
}
