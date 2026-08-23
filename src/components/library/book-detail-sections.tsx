'use client';

import * as React from 'react';
import { BookOpen, ChevronDown, Loader2, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { bookStatusToneClass, type BookStatus } from '@/lib/ui/book-status';
import { formatLanguageName } from '@/lib/utils/language';
import type { Dictionary } from '@/lib/utils/i18n';
import type { Genre, LibraryEntryWithBook, LinkedEdition } from '@/lib/queries/library';

interface BookDetailHeroProps {
  book: LibraryEntryWithBook['book'];
  authors: LibraryEntryWithBook['authors'];
  displayTitle: string;
  status: BookStatus;
  dict: Dictionary;
}

export function BookDetailHero({ book, authors, displayTitle, status, dict }: BookDetailHeroProps) {
  const statusLabels: Record<BookStatus, string> = {
    read: dict.status.read,
    reading: dict.status.reading,
    want_to_read: dict.status.wantToRead,
    to_buy: dict.status.toBuy,
  };

  return (
    <section
      aria-labelledby="book-detail-title"
      className="grid min-w-0 grid-cols-[minmax(0,7rem)_minmax(0,1fr)] items-start gap-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-7 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10"
      data-testid="book-identity-hero"
    >
      <div
        className="relative aspect-[2/3] w-full overflow-hidden rounded-card border border-line bg-surface shadow-card"
        data-testid="book-detail-cover"
      >
        {book.cover_url ? (
          <>
            {/* Canonical covers may be provider/storage URLs; runtime cover validation remains authoritative. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={book.cover_url} alt={displayTitle} className="h-full w-full object-cover" />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <div className="flex flex-col items-center gap-2 px-2 text-center text-content-muted">
              <BookOpen className="h-10 w-10 sm:h-14 sm:w-14" aria-hidden="true" />
              <span className="text-[10px] font-semibold uppercase tracking-wide sm:text-xs">
                {dict.bookDetail.noCoverLabel}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-4 pt-1 sm:space-y-5 sm:pt-3">
        <Badge
          className={bookStatusToneClass(status)}
          data-testid="book-detail-status-badge"
        >
          {statusLabels[status]}
        </Badge>
        <div className="min-w-0 space-y-2">
          <h1
            id="book-detail-title"
            className="break-words text-2xl font-bold leading-tight tracking-tight text-content sm:text-4xl lg:text-5xl"
            data-testid="book-detail-title"
          >
            {displayTitle}
          </h1>
          {book.subtitle && (
            <p className="text-sm leading-relaxed text-content-muted sm:text-lg" data-testid="book-detail-subtitle">
              {book.subtitle}
            </p>
          )}
          <p className="break-words text-sm font-semibold text-action sm:text-base" data-testid="book-detail-author">
            {authors.length > 0
              ? authors.map((author) => author.name).join(', ')
              : dict.bookDetail.unknownAuthorLabel}
          </p>
        </div>
      </div>
    </section>
  );
}

interface BookInformationProps {
  book: LibraryEntryWithBook['book'];
  formattedLanguage: string | null;
  genres: Genre[];
  dict: Dictionary;
}

export function BookInformation({ book, formattedLanguage, genres, dict }: BookInformationProps) {
  const fields = [
    book.publisher ? { label: dict.bookDetail.publisherLabel, value: book.publisher } : null,
    book.publication_year
      ? { label: dict.bookDetail.publicationYearLabel, value: String(book.publication_year) }
      : null,
    formattedLanguage ? { label: dict.bookDetail.languageLabel, value: formattedLanguage } : null,
    book.primary_isbn ? { label: dict.bookDetail.isbnLabel, value: book.primary_isbn } : null,
  ].filter((field): field is { label: string; value: string } => field !== null);

  if (fields.length === 0 && genres.length === 0) return null;

  return (
    <section aria-labelledby="book-information-heading" className="space-y-5" data-testid="book-information-section">
      <h2 id="book-information-heading" className="text-lg font-semibold text-content sm:text-xl">
        {dict.bookDetail.bookInformationTitle}
      </h2>
      <dl className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2" data-testid="core-metadata-card">
        {fields.map((field) => (
          <div key={field.label} className="min-w-0 border-b border-line pb-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-content-muted">{field.label}</dt>
            <dd className="mt-1 break-words text-sm font-medium text-content-secondary">{field.value}</dd>
          </div>
        ))}
      </dl>
      {genres.length > 0 && (
        <div className="space-y-2" data-testid="book-genres">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-content-muted">{dict.organization.genresLabel}</h3>
          <ul className="flex flex-wrap gap-2" aria-label={dict.organization.genresLabel}>
            {genres.map((genre) => <li key={genre.id} className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-content-secondary">{genre.name}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}

interface MetadataDisclosureProps {
  preferredEdition: LinkedEdition;
  editions: LinkedEdition[];
  isTurkish: boolean;
  dict: Dictionary;
  metadataButtonLabel: string;
  metadataComplete: boolean;
  enriching: boolean;
  checkingLabel: string;
  onEnrich: () => void;
  onSetPreferredEdition: (editionId: string) => void;
  updatingPreferredEdition: boolean;
  focusMetadata?: boolean;
}

export function MetadataDisclosure({
  preferredEdition,
  editions,
  isTurkish,
  dict,
  metadataButtonLabel,
  metadataComplete,
  enriching,
  checkingLabel,
  onEnrich,
  onSetPreferredEdition,
  updatingPreferredEdition,
  focusMetadata = false,
}: MetadataDisclosureProps) {
  const [expanded, setExpanded] = React.useState(focusMetadata);
  const panelId = React.useId();

  return (
    <section aria-labelledby="additional-metadata-heading" className="border-t border-line pt-2" data-testid="metadata-disclosure-section">
      <h2 id="additional-metadata-heading">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded((current) => !current)}
          className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-control py-2 text-left text-sm font-semibold text-content-secondary transition-colors hover:text-content"
          data-testid="metadata-disclosure-trigger"
        >
          <span className="min-w-0 break-words">{dict.bookDetail.editionsAdditionalTitle}</span>
          <span className="flex shrink-0 items-center gap-2 text-xs text-content-muted">
            {editions.length > 0 && <span aria-label={dict.bookDetail.editionCountLabel.replace('{count}', String(editions.length))}>{editions.length}</span>}
            <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
          </span>
        </button>
      </h2>

      {expanded && (
        <div id={panelId} className="space-y-5 pb-2 pt-4" data-testid="metadata-disclosure-panel">
          {editions.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="editions-languages-section">
              {[preferredEdition, ...editions].map((edition) => {
                const editionLanguage = formatLanguageName(edition.language, isTurkish);
                const isPreferred = edition.id === preferredEdition.id;
                return (
                  <article key={edition.id} className="min-w-0 rounded-control bg-surface px-4 py-3">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <h3 className="min-w-0 break-words text-sm font-semibold text-content">
                        {edition.publisher || edition.title}
                      </h3>
                      <div className="flex shrink-0 flex-col items-end gap-1 text-xs font-medium">
                        {isPreferred && <span className="text-action" data-testid="preferred-edition-marker">{dict.bookDetail.preferredEditionLabel}</span>}
                        {editionLanguage && <span className="text-content-muted">{editionLanguage}</span>}
                      </div>
                    </div>
                    <p className="mt-1 break-words text-xs text-content-muted">
                      {[
                        edition.publication_year
                          ? `${dict.bookDetail.publicationYearLabel}: ${edition.publication_year}`
                          : null,
                        edition.primary_isbn ? `${dict.bookDetail.isbnLabel}: ${edition.primary_isbn}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {!isPreferred && <button type="button" onClick={() => onSetPreferredEdition(edition.id)} disabled={updatingPreferredEdition} className="mt-3 inline-flex min-h-11 items-center rounded-control border border-line px-3 text-xs font-semibold text-content-secondary hover:border-action hover:text-action disabled:opacity-50" data-testid={`set-preferred-edition-${edition.id}`}>{dict.bookDetail.setPreferredEdition}</button>}
                  </article>
                );
              })}
            </div>
          )}

          <Button
            type="button"
            variant={metadataComplete ? 'ghost' : 'outline'}
            onClick={onEnrich}
            disabled={enriching}
            aria-busy={enriching}
            className="w-full sm:w-auto"
            data-testid="find-metadata-button"
          >
            {enriching ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{enriching ? checkingLabel : metadataButtonLabel}</span>
          </Button>
        </div>
      )}
    </section>
  );
}
