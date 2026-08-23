'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Calendar, Check, Loader2, Share2, Trash2 } from 'lucide-react';
import {
  enrichBookMetadataAction,
  setPreferredEditionAction,
  removeLibraryEntry,
  toggleBookShareAction,
  updateEntryReadDate,
  updateEntryStartDate,
  updateEntryStatus,
} from '@/lib/actions/library';
import {
  BookDetailHero,
  BookInformation,
  MetadataDisclosure,
} from '@/components/library/book-detail-sections';
import { ShareModal } from '@/components/library/share-modal';
import { BookCategoriesControl } from '@/components/library/book-categories-control';
import { PersonalAnnotationsSection, PersonalRatingControl } from '@/components/library/personal-book-section';
import { StatusSelector } from '@/components/library/status-selector';
import { Button } from '@/components/ui/button';
import { isGenuineDescription } from '@/lib/services/books/normalization';
import { bookStatusToneClass } from '@/lib/ui/book-status';
import { formatLanguageName } from '@/lib/utils/language';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import type { LibraryCategoryWithCount, LibraryEntryWithBook, PersonalBookLayer } from '@/lib/queries/library';
import type { Dictionary } from '@/lib/utils/i18n';
import type { Database } from '@/types/database';
import type { EnrichmentFieldName } from '@/lib/services/books/metadata-enrichment';

type BookStatus = Database['public']['Enums']['book_status'];

interface BookDetailClientProps {
  entry: LibraryEntryWithBook;
  dict: Dictionary;
  ownerDisplayName?: string;
  allCategories?: LibraryCategoryWithCount[];
  personalLayer?: PersonalBookLayer;
  focusMetadata?: boolean;
}

interface LifecyclePanelProps {
  entry: LibraryEntryWithBook;
  status: BookStatus;
  isTurkish: boolean;
  dict: Dictionary;
  startedAt: string;
  readAt: string;
  isEditingStartDate: boolean;
  isEditingReadDate: boolean;
  updatingStartDate: boolean;
  updatingReadDate: boolean;
  onStartedAtChange: (value: string) => void;
  onReadAtChange: (value: string) => void;
  onEditStartDate: () => void;
  onEditReadDate: () => void;
  onSaveStartDate: () => void;
  onSaveReadDate: () => void;
  onCancelStartDate: () => void;
  onCancelReadDate: () => void;
}

function formatFullReadDate(dateStr: string, isTurkish: boolean): string {
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length !== 3) return dateStr;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  const date = new Date(Date.UTC(year, month, day));
  return date.toLocaleDateString(isTurkish ? 'tr-TR' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function LifecyclePanel({
  entry,
  status,
  isTurkish,
  dict,
  startedAt,
  readAt,
  isEditingStartDate,
  isEditingReadDate,
  updatingStartDate,
  updatingReadDate,
  onStartedAtChange,
  onReadAtChange,
  onEditStartDate,
  onEditReadDate,
  onSaveStartDate,
  onSaveReadDate,
  onCancelStartDate,
  onCancelReadDate,
}: LifecyclePanelProps) {
  const lifecycleField = status === 'reading' ? 'started_at' : status === 'read' ? 'read_at' : 'added_at';
  const lifecycleLabels: Record<BookStatus, string> = {
    want_to_read: dict.bookDetail.addedToLibraryLabel,
    reading: dict.bookDetail.startedReadingLabel,
    read: dict.bookDetail.readDateLabel,
    to_buy: dict.bookDetail.addedToBuyListLabel,
  };
  const lifecycleDate =
    status === 'reading'
      ? entry.started_at
      : status === 'read'
        ? entry.read_at
        : entry.added_at;
  const isEditing = status === 'reading' ? isEditingStartDate : isEditingReadDate;
  const isUpdating = status === 'reading' ? updatingStartDate : updatingReadDate;
  const canEdit = status === 'reading' || status === 'read';
  const inputValue = status === 'reading' ? startedAt : readAt;
  const onInputChange = status === 'reading' ? onStartedAtChange : onReadAtChange;
  const onEdit = status === 'reading' ? onEditStartDate : onEditReadDate;
  const onSave = status === 'reading' ? onSaveStartDate : onSaveReadDate;
  const onCancel = status === 'reading' ? onCancelStartDate : onCancelReadDate;
  const testPrefix = status === 'reading' ? 'started-reading-date' : 'read-date';

  return (
    <div
      className={`status-tone rounded-control p-4 ${bookStatusToneClass(status)}`}
      data-testid="status-lifecycle-card"
      data-lifecycle-field={lifecycleField}
    >
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
          <h3 className="break-words text-xs font-semibold uppercase tracking-wide">
            {lifecycleLabels[status]}
          </h3>
        </div>
        {canEdit && !isEditing && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onEdit}
            className="shrink-0 text-current hover:text-current"
            data-testid={`${testPrefix}-edit-button`}
          >
            {status === 'reading' ? dict.bookDetail.startDateEdit : dict.bookDetail.readDateEdit}
          </Button>
        )}
      </div>

      {canEdit && isEditing ? (
        <div className="mt-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]" data-testid={`${testPrefix}-editor`}>
          <input
            type="date"
            value={inputValue}
            onChange={(event) => onInputChange(event.target.value)}
            disabled={isUpdating}
            aria-label={lifecycleLabels[status]}
            className="h-11 w-full min-w-0 rounded-control border border-line-strong bg-app px-3 text-sm text-content focus:border-focus"
            data-testid={`${testPrefix}-input`}
          />
          <Button
            type="button"
            onClick={onSave}
            disabled={isUpdating}
            className="w-full sm:w-auto"
            data-testid={`${testPrefix}-save-button`}
          >
            {isUpdating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
            <span>{dict.bookDetail.readDateSave}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isUpdating}
            className="w-full sm:w-auto"
            data-testid={`${testPrefix}-cancel-button`}
          >
            {dict.bookDetail.readDateCancel}
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-sm font-medium text-current" data-testid="lifecycle-date-value">
          {lifecycleDate
            ? formatFullReadDate(lifecycleDate, isTurkish)
            : dict.bookDetail.notSetLabel}
        </p>
      )}
    </div>
  );
}

export function BookDetailClient({
  entry,
  dict,
  ownerDisplayName,
  allCategories = [],
  personalLayer = { rating: null, notes: [], quotes: [] },
  focusMetadata = false,
}: BookDetailClientProps) {
  const router = useRouter();
  const isTurkish = dict.library.title === 'Kütüphanem';
  const { book, authors } = entry;
  const displayTitle = normalizeBookTitle(book.title);

  const [status, setStatus] = useState<BookStatus>(entry.status);
  const [startedAt, setStartedAt] = useState(
    entry.started_at ? entry.started_at.split('T')[0] : new Date().toISOString().split('T')[0]
  );
  const [readAt, setReadAt] = useState(
    entry.read_at ? entry.read_at.split('T')[0] : new Date().toISOString().split('T')[0]
  );
  const [isEditingStartDate, setIsEditingStartDate] = useState(false);
  const [isEditingReadDate, setIsEditingReadDate] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updatingStartDate, setUpdatingStartDate] = useState(false);
  const [updatingReadDate, setUpdatingReadDate] = useState(false);
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [updatingPreferredEdition, setUpdatingPreferredEdition] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [isBookShared, setIsBookShared] = useState(entry.is_shared);
  const [shareData, setShareData] = useState({ title: '', text: '', url: '' });
  const [removing, setRemoving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const formattedLanguage = formatLanguageName(book.language, isTurkish);
  const hasCoreMetadata = !!(book.primary_isbn && book.publisher && book.language);
  const hasAnyCoreField = !!(book.publisher || book.publication_year || formattedLanguage || book.primary_isbn);
  const editions = entry.editions ?? [];

  const handleSetPreferredEdition = async (editionId: string) => {
    if (updatingPreferredEdition) return;
    setUpdatingPreferredEdition(true);
    setMessage(null);
    const result = await setPreferredEditionAction(entry.id, editionId);
    setUpdatingPreferredEdition(false);
    if (!result.success) {
      setMessage({ type: 'error', text: dict.bookDetail.preferredEditionUpdateError });
      return;
    }
    setMessage({ type: 'success', text: dict.bookDetail.preferredEditionUpdated });
    router.refresh();
  };

  let metadataButtonLabel = dict.bookDetail.findMetadataButton;
  if (book.cover_url && !hasCoreMetadata) {
    metadataButtonLabel = dict.bookDetail.findMissingMetadataButton;
  } else if (book.cover_url && hasCoreMetadata) {
    metadataButtonLabel = dict.bookDetail.improveMetadataButton;
  }

  const handleShareClick = () => {
    const token = entry.share_token || entry.id;
    const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/b/${token}` : '';
    const authorText = authors.length > 0
      ? isTurkish
        ? authors.map((author) => author.name).join(', ')
        : `by ${authors.map((author) => author.name).join(', ')}`
      : '';
    const ownerAttribution = ownerDisplayName
      ? dict.share.sharedFromOwnerPrefix.replace('{name}', ownerDisplayName)
      : '';

    setShareData({
      title: displayTitle,
      text: [authorText, ownerAttribution].filter(Boolean).join('\n\n'),
      url: shareUrl,
    });
    setShowShareModal(true);
  };

  const handleEnableSharing = async () => {
    const result = await toggleBookShareAction(entry.id, true);
    if (result.success) {
      setIsBookShared(true);
      return { success: true };
    }
    return { success: false, error: dict.share.shareActionError };
  };

  const handleDisableSharing = async () => {
    const result = await toggleBookShareAction(entry.id, false);
    if (result.success) {
      setIsBookShared(false);
      return { success: true };
    }
    return { success: false, error: dict.share.shareActionError };
  };

  const handleStatusChange = async (newStatus: BookStatus) => {
    if (newStatus === status || updatingStatus) return;
    setUpdatingStatus(true);
    setMessage(null);
    const result = await updateEntryStatus(entry.id, newStatus);
    setUpdatingStatus(false);
    if (result.success) {
      setStatus(newStatus);
      setMessage({ type: 'success', text: dict.bookDetail.statusUpdateSuccess });
      router.refresh();
    } else {
      setMessage({ type: 'error', text: result.error || dict.bookDetail.statusUpdateError });
    }
  };

  const handleSaveStartDate = async () => {
    if (updatingStartDate) return;
    setUpdatingStartDate(true);
    setMessage(null);
    const result = await updateEntryStartDate(entry.id, startedAt);
    setUpdatingStartDate(false);
    if (result.success) {
      setIsEditingStartDate(false);
      setMessage({ type: 'success', text: dict.bookDetail.startDateUpdateSuccess });
      router.refresh();
    } else {
      setMessage({ type: 'error', text: result.error || dict.bookDetail.startDateUpdateError });
    }
  };

  const handleSaveReadDate = async () => {
    if (updatingReadDate) return;
    setUpdatingReadDate(true);
    setMessage(null);
    const result = await updateEntryReadDate(entry.id, readAt);
    setUpdatingReadDate(false);
    if (result.success) {
      setIsEditingReadDate(false);
      setMessage({ type: 'success', text: dict.bookDetail.readDateUpdateSuccess });
      router.refresh();
    } else {
      setMessage({ type: 'error', text: result.error || dict.bookDetail.readDateUpdateError });
    }
  };

  const handleRemove = async () => {
    if (removing) return;
    setRemoving(true);
    setMessage(null);
    const result = await removeLibraryEntry(entry.id);
    if (result.success) {
      router.push('/library');
      router.refresh();
    } else {
      setRemoving(false);
      setShowRemoveConfirm(false);
      setMessage({ type: 'error', text: result.error || dict.bookDetail.removeError });
    }
  };

  const handleEnrichMetadata = async () => {
    if (enriching) return;
    setEnriching(true);
    setMessage(null);
    try {
      const result = await enrichBookMetadataAction(entry.id);

      if (result.status === 'updated') {
        const labels: Record<EnrichmentFieldName, string> = {
          subtitle: dict.bookDetail.subtitleLabel,
          description: dict.bookDetail.descriptionLabel,
          publisher: dict.bookDetail.publisherLabel,
          publication_year: dict.bookDetail.publicationYearLabel,
          language: dict.bookDetail.languageLabel,
          cover_url: dict.bookDetail.coverLabel,
        };
        const changes = result.changedFields.map((field) => labels[field]);
        if (result.genresAdded > 0) {
          changes.push(`${dict.bookDetail.genreLabel} (${result.genresAdded})`);
        }
        setMessage({
          type: 'success',
          text: dict.bookDetail.enrichUpdated.replace('{fields}', changes.join(', ')),
        });
        router.refresh();
        return;
      }

      if (result.status === 'no_improvements') {
        setMessage({ type: 'info', text: dict.bookDetail.enrichNoImprovements });
        return;
      }

      if (result.status === 'unavailable') {
        setMessage({ type: 'error', text: dict.bookDetail.enrichUnavailable });
        return;
      }

      setMessage({ type: 'error', text: dict.bookDetail.enrichError });
    } catch {
      setMessage({ type: 'error', text: dict.bookDetail.enrichError });
    } finally {
      setEnriching(false);
    }
  };

  return (
    <div className="min-w-0 space-y-10" data-testid="book-detail-page" data-status={status}>
      <nav aria-label={dict.bookDetail.backToLibrary}>
        <Link
          href="/library"
          className="inline-flex min-h-11 items-center gap-2 rounded-control text-sm font-medium text-content-muted transition-colors hover:text-content"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{dict.bookDetail.backToLibrary}</span>
        </Link>
      </nav>

      {message && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          aria-live={message.type === 'error' ? 'assertive' : 'polite'}
          className={`rounded-control border p-4 text-sm font-medium ${
            message.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : message.type === 'info'
                ? 'border-line bg-surface text-content-secondary'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {message.text}
        </div>
      )}

      <BookDetailHero book={book} authors={authors} displayTitle={displayTitle} status={status} dict={dict} />

      <div className="grid min-w-0 gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-x-10">
        <div className="min-w-0 space-y-12 lg:col-start-2 lg:max-w-3xl">
          <section aria-labelledby="my-library-heading" className="space-y-5" data-testid="my-library-section">
            <h2 id="my-library-heading" className="text-lg font-semibold text-content sm:text-xl">
              {dict.bookDetail.myLibraryTitle}
            </h2>
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-content-muted">
                {dict.bookDetail.statusLabel}
              </h3>
              <StatusSelector value={status} onChange={handleStatusChange} dict={dict} disabled={updatingStatus} />
            </div>
            <LifecyclePanel
              entry={entry}
              status={status}
              isTurkish={isTurkish}
              dict={dict}
              startedAt={startedAt}
              readAt={readAt}
              isEditingStartDate={isEditingStartDate}
              isEditingReadDate={isEditingReadDate}
              updatingStartDate={updatingStartDate}
              updatingReadDate={updatingReadDate}
              onStartedAtChange={setStartedAt}
              onReadAtChange={setReadAt}
              onEditStartDate={() => setIsEditingStartDate(true)}
              onEditReadDate={() => setIsEditingReadDate(true)}
              onSaveStartDate={handleSaveStartDate}
              onSaveReadDate={handleSaveReadDate}
              onCancelStartDate={() => setIsEditingStartDate(false)}
              onCancelReadDate={() => setIsEditingReadDate(false)}
            />
            <PersonalRatingControl entryId={entry.id} initialRating={personalLayer.rating} dict={dict} />
            <BookCategoriesControl entryId={entry.id} categories={allCategories} assignedCategories={entry.categories || []} dict={dict} />
          </section>

          {(hasAnyCoreField || (entry.genres?.length ?? 0) > 0) && <BookInformation book={book} formattedLanguage={formattedLanguage} genres={entry.genres || []} dict={dict} />}

          {book.description && isGenuineDescription(book.description) && (
            <section aria-labelledby="book-description-heading" className="max-w-2xl space-y-4" data-testid="book-description-section">
              <h2 id="book-description-heading" className="text-lg font-semibold text-content sm:text-xl">
                {dict.bookDetail.descriptionLabel}
              </h2>
              <p className="whitespace-pre-line text-sm leading-7 text-content-secondary sm:text-base">
                {book.description}
              </p>
            </section>
          )}

          <MetadataDisclosure
            preferredEdition={book}
            editions={editions}
            isTurkish={isTurkish}
            dict={dict}
            metadataButtonLabel={metadataButtonLabel}
            metadataComplete={!!book.cover_url && hasCoreMetadata}
            enriching={enriching}
            checkingLabel={dict.bookDetail.enrichChecking}
            onEnrich={handleEnrichMetadata}
            onSetPreferredEdition={handleSetPreferredEdition}
            updatingPreferredEdition={updatingPreferredEdition}
            focusMetadata={focusMetadata}
          />

          <PersonalAnnotationsSection entryId={entry.id} initialLayer={personalLayer} dict={dict} />

          <section aria-labelledby="sharing-heading" className="space-y-4 border-t border-line pt-8" data-testid="sharing-section" data-shared={isBookShared ? 'true' : 'false'}>
            <h2 id="sharing-heading" className="text-lg font-semibold text-content sm:text-xl">
              {dict.bookDetail.sharingTitle}
            </h2>
            <Button type="button" variant="outline" onClick={handleShareClick} data-testid="share-book-button">
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>{dict.share.shareButton}</span>
            </Button>
          </section>

          <section aria-labelledby="advanced-heading" className="space-y-4 border-t border-line pt-8" data-testid="advanced-section">
            <h2 id="advanced-heading" className="text-sm font-semibold text-content-muted">
              {dict.bookDetail.advancedTitle}
            </h2>
            {showRemoveConfirm ? (
              <div className="space-y-4 rounded-control border border-rose-500/30 bg-rose-500/10 p-4" data-testid="remove-confirm-box">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-rose-300">{dict.bookDetail.removeConfirmTitle}</h3>
                  <p className="text-xs leading-relaxed text-content-muted">{dict.bookDetail.removeConfirmMessage}</p>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                  <Button type="button" variant="destructive" onClick={handleRemove} disabled={removing} data-testid="confirm-remove-button">
                    {removing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>{dict.bookDetail.removeConfirmButton}</span>
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setShowRemoveConfirm(false)} disabled={removing}>
                    {dict.bookDetail.removeCancelButton}
                  </Button>
                </div>
              </div>
            ) : (
              <Button type="button" variant="ghost" onClick={() => setShowRemoveConfirm(true)} className="text-rose-300 hover:text-rose-200" data-testid="remove-book-button">
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{dict.bookDetail.removeButton}</span>
              </Button>
            )}
          </section>
        </div>
      </div>

      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title={shareData.title || displayTitle}
        text={shareData.text}
        url={shareData.url || (typeof window !== 'undefined' ? `${window.location.origin}/b/${entry.share_token || entry.id}` : '')}
        dict={dict}
        shareKind="book"
        isShared={isBookShared}
        onEnableSharing={handleEnableSharing}
        onDisableSharing={handleDisableSharing}
      />
    </div>
  );
}
