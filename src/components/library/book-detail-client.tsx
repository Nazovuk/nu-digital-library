'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, Trash2, BookOpen, Check, Loader2, ArrowLeft, Sparkles, Share2 } from 'lucide-react';
import Link from 'next/link';
import { updateEntryStatus, updateEntryReadDate, updateEntryStartDate, removeLibraryEntry, toggleBookShareAction } from '@/lib/actions/library';
import { StatusSelector } from '@/components/library/status-selector';
import { EnrichMetadataModal } from '@/components/library/enrich-metadata-modal';
import { ShareModal } from '@/components/library/share-modal';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { formatLanguageName } from '@/lib/utils/language';
import { isGenuineDescription } from '@/lib/services/books/normalization';
import type { LibraryEntryWithBook } from '@/lib/queries/library';
import type { Dictionary } from '@/lib/utils/i18n';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];

interface BookDetailClientProps {
  entry: LibraryEntryWithBook;
  dict: Dictionary;
  ownerDisplayName?: string;
}

function formatFullReadDate(dateStr: string, isTr: boolean): string {
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length !== 3) return dateStr;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  const d = new Date(Date.UTC(year, month, day));
  return d.toLocaleDateString(isTr ? 'tr-TR' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function BookDetailClient({ entry, dict, ownerDisplayName }: BookDetailClientProps) {
  const router = useRouter();
  const isTr = dict.library.title === 'Kütüphanem';
  const { book, authors } = entry;
  const displayTitle = normalizeBookTitle(book.title);

  const [status, setStatus] = useState<BookStatus>(entry.status);
  const [startedAt, setStartedAt] = useState<string>(
    entry.started_at ? entry.started_at.split('T')[0] : new Date().toISOString().split('T')[0]
  );
  const [readAt, setReadAt] = useState<string>(
    entry.read_at ? entry.read_at.split('T')[0] : new Date().toISOString().split('T')[0]
  );
  const [isEditingStartDate, setIsEditingStartDate] = useState(false);
  const [isEditingReadDate, setIsEditingReadDate] = useState(false);

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [updatingStartDate, setUpdatingStartDate] = useState(false);
  const [updatingReadDate, setUpdatingReadDate] = useState(false);
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [showEnrichModal, setShowEnrichModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareData, setShareData] = useState<{ title: string; text: string; url: string }>({
    title: '',
    text: '',
    url: '',
  });
  const [removing, setRemoving] = useState(false);

  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const formattedLang = formatLanguageName(book.language, isTr);

  const handleShareClick = async () => {
    // Explicitly toggle is_shared = true for individual sharing
    const shareRes = await toggleBookShareAction(entry.id, true);
    const token = shareRes.shareToken || entry.share_token || entry.id;
    const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/b/${token}` : '';
    
    const authorText = authors.length > 0 ? (isTr ? `${authors.map((a) => a.name).join(', ')}` : `by ${authors.map((a) => a.name).join(', ')}`) : '';
    const ownerAttr = ownerDisplayName ? (isTr ? `${ownerDisplayName} kullanıcısının Kütüphanesinden` : `From ${ownerDisplayName}’s Library`) : '';
    const shareText = [authorText, ownerAttr].filter(Boolean).join('\n\n');

    setShareData({
      title: displayTitle,
      text: shareText,
      url: shareUrl,
    });
    setShowShareModal(true);
  };

  const handleStatusChange = async (newStatus: BookStatus) => {
    if (newStatus === status || updatingStatus) return;

    setUpdatingStatus(true);
    setMessage(null);

    const res = await updateEntryStatus(entry.id, newStatus);
    setUpdatingStatus(false);

    if (res.success) {
      setStatus(newStatus);
      setMessage({ type: 'success', text: dict.bookDetail.statusUpdateSuccess });
      router.refresh();
    } else {
      setMessage({ type: 'error', text: res.error || dict.bookDetail.statusUpdateError });
    }
  };

  const handleSaveStartDate = async () => {
    if (updatingStartDate) return;

    setUpdatingStartDate(true);
    setMessage(null);

    const res = await updateEntryStartDate(entry.id, startedAt);
    setUpdatingStartDate(false);

    if (res.success) {
      setIsEditingStartDate(false);
      setMessage({ type: 'success', text: isTr ? 'Okunma başlangıç tarihi güncellendi.' : 'Start date updated.' });
      router.refresh();
    } else {
      setMessage({ type: 'error', text: res.error || (isTr ? 'Okunma başlangıç tarihi güncellenemedi.' : 'Failed to update start date.') });
    }
  };

  const handleSaveReadDate = async () => {
    if (updatingReadDate) return;

    setUpdatingReadDate(true);
    setMessage(null);

    const res = await updateEntryReadDate(entry.id, readAt);
    setUpdatingReadDate(false);

    if (res.success) {
      setIsEditingReadDate(false);
      setMessage({ type: 'success', text: dict.bookDetail.readDateUpdateSuccess });
      router.refresh();
    } else {
      setMessage({ type: 'error', text: res.error || dict.bookDetail.readDateUpdateError });
    }
  };

  const handleRemove = async () => {
    if (removing) return;

    setRemoving(true);
    setMessage(null);

    const res = await removeLibraryEntry(entry.id);
    if (res.success) {
      router.push('/library');
      router.refresh();
    } else {
      setRemoving(false);
      setShowRemoveConfirm(false);
      setMessage({ type: 'error', text: res.error || 'Failed to remove book.' });
    }
  };

  // Metadata completeness checks for Find Metadata button
  const hasCover = !!book.cover_url;
  const hasCoreMetadata = !!(book.primary_isbn && book.publisher && book.language);

  let metadataButtonLabel = dict.bookDetail.findMetadataButton; // "Find Cover & Metadata"
  if (hasCover && !hasCoreMetadata) {
    metadataButtonLabel = isTr ? 'Eksik Bilgileri Tamamla' : 'Find Missing Metadata';
  } else if (hasCover && hasCoreMetadata) {
    metadataButtonLabel = isTr ? 'Bilgileri İyileştir' : 'Improve Metadata';
  }

  // Check if there are metadata fields to render in Core Metadata card
  const hasAnyCoreField = !!(book.publisher || book.publication_year || formattedLang || book.primary_isbn);

  return (
    <div className="space-y-8" data-testid="book-detail-page" data-status={status}>
      {/* Top Header: Back Link & Share Action */}
      <div className="flex items-center justify-between">
        <Link
          href="/library"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{dict.bookDetail.backToLibrary}</span>
        </Link>

        <button
          type="button"
          onClick={handleShareClick}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 font-semibold text-xs rounded-xl border border-amber-500/30 transition-all cursor-pointer shadow-sm"
          data-testid="share-book-button"
        >
          <Share2 className="h-4 w-4" />
          <span>{dict.share.shareButton}</span>
        </button>
      </div>

      {/* Message Banner */}
      {message && (
        <div
          className={`rounded-xl p-4 text-sm font-medium ${
            message.type === 'success'
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
              : 'bg-red-500/10 border border-red-500/30 text-red-400'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Hero Section: Cover & Primary Details */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
        {/* Cover Image */}
        <div className="relative aspect-[2/3] w-full max-w-xs mx-auto md:max-w-none rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 shadow-2xl" data-testid="book-detail-cover">
          {book.cover_url ? (
            <img src={book.cover_url} alt={displayTitle} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <div className="flex flex-col items-center gap-2 text-slate-600">
                <BookOpen className="h-16 w-16" />
                <span className="text-xs font-medium tracking-wide uppercase">No Cover</span>
              </div>
            </div>
          )}
        </div>

        {/* Book Info & Controls */}
        <div className="md:col-span-2 space-y-6">
          <div className="space-y-2 border-b border-slate-800 pb-6">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white" data-testid="book-detail-title">{displayTitle}</h1>
            {book.subtitle && <p className="text-lg text-slate-400">{book.subtitle}</p>}
            <p className="text-base font-semibold text-amber-500" data-testid="book-detail-author">
              {authors.length > 0 ? authors.map((a) => a.name).join(', ') : 'Unknown Author'}
            </p>
          </div>

          {/* Reading Status Selector */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              {dict.bookDetail.statusLabel}
            </label>
            <StatusSelector
              value={status}
              onChange={handleStatusChange}
              dict={dict}
              disabled={updatingStatus}
            />
          </div>

          {/* Status-specific Lifecycle Information Card */}
          <div
            className="space-y-2 bg-slate-900/60 border border-slate-800 rounded-xl p-4"
            data-testid="status-lifecycle-card"
            data-lifecycle-field={status === 'reading' ? 'started_at' : status === 'read' ? 'read_at' : 'added_at'}
          >
            {status === 'want_to_read' && (
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-purple-400">
                <Calendar className="h-4 w-4 text-purple-400" />
                <span>{isTr ? 'Kütüphaneye Eklendi:' : 'Added to Library:'}</span>
                <span className="text-slate-200 normal-case font-medium ml-1">
                  {formatFullReadDate(entry.added_at, isTr)}
                </span>
              </div>
            )}

            {status === 'reading' && (
              <div className="space-y-2" data-testid="started-reading-date-section">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
                    <Calendar className="h-4 w-4 text-blue-400" />
                    <span>{isTr ? 'Okunmaya Başlandı:' : 'Started Reading:'}</span>
                  </div>

                  {!isEditingStartDate && (
                    <button
                      type="button"
                      onClick={() => setIsEditingStartDate(true)}
                      className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors"
                      data-testid="started-reading-date-edit-button"
                    >
                      {dict.bookDetail.readDateEdit}
                    </button>
                  )}
                </div>

                {isEditingStartDate ? (
                  <div className="flex items-center gap-2 pt-2">
                    <input
                      type="date"
                      value={startedAt}
                      onChange={(e) => setStartedAt(e.target.value)}
                      disabled={updatingStartDate}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                      data-testid="started-reading-date-input"
                    />
                    <button
                      type="button"
                      onClick={handleSaveStartDate}
                      disabled={updatingStartDate}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-blue-400 transition-colors"
                      data-testid="started-reading-date-save-button"
                    >
                      {updatingStartDate ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                      <span>{dict.bookDetail.readDateSave}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingStartDate(false)}
                      disabled={updatingStartDate}
                      className="rounded-lg border border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
                      data-testid="started-reading-date-cancel-button"
                    >
                      {dict.bookDetail.readDateCancel}
                    </button>
                  </div>
                ) : (
                  <p className="text-sm font-medium text-slate-200">
                    {entry.started_at ? formatFullReadDate(entry.started_at, isTr) : (isTr ? 'Belirtilmedi' : 'Not set')}
                  </p>
                )}
              </div>
            )}

            {status === 'to_buy' && (
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-400">
                <Calendar className="h-4 w-4 text-rose-400" />
                <span>{isTr ? 'Satın Alma Listesine Eklendi:' : 'Added to Buy List:'}</span>
                <span className="text-slate-200 normal-case font-medium ml-1">
                  {formatFullReadDate(entry.added_at, isTr)}
                </span>
              </div>
            )}

            {status === 'read' && (
              <div className="space-y-2" data-testid="read-date-section">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    <Calendar className="h-4 w-4 text-emerald-400" />
                    <span>{dict.bookDetail.readDateLabel}</span>
                  </div>

                  {!isEditingReadDate && (
                    <button
                      type="button"
                      onClick={() => setIsEditingReadDate(true)}
                      className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      {dict.bookDetail.readDateEdit}
                    </button>
                  )}
                </div>

                {isEditingReadDate ? (
                  <div className="flex items-center gap-2 pt-2">
                    <input
                      type="date"
                      value={readAt}
                      onChange={(e) => setReadAt(e.target.value)}
                      disabled={updatingReadDate}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      data-testid="read-date-input"
                    />
                    <button
                      type="button"
                      onClick={handleSaveReadDate}
                      disabled={updatingReadDate}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
                    >
                      {updatingReadDate ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                      <span>{dict.bookDetail.readDateSave}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingReadDate(false)}
                      disabled={updatingReadDate}
                      className="rounded-lg border border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
                    >
                      {dict.bookDetail.readDateCancel}
                    </button>
                  </div>
                ) : (
                  <p className="text-sm font-medium text-slate-200">
                    {entry.read_at ? formatFullReadDate(entry.read_at, isTr) : 'Not set'}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Standardized Core Metadata Card */}
          {hasAnyCoreField && (
            <div className="grid grid-cols-2 gap-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-4 text-xs" data-testid="core-metadata-card">
              {book.publisher && (
                <div>
                  <span className="block font-medium text-slate-500">{dict.bookDetail.publisherLabel}</span>
                  <span className="font-semibold text-slate-200">{book.publisher}</span>
                </div>
              )}
              {book.publication_year && (
                <div>
                  <span className="block font-medium text-slate-500">{dict.bookDetail.publicationYearLabel}</span>
                  <span className="font-semibold text-slate-200">{book.publication_year}</span>
                </div>
              )}
              {formattedLang && (
                <div>
                  <span className="block font-medium text-slate-500">{dict.bookDetail.languageLabel}</span>
                  <span className="font-semibold text-slate-200">{formattedLang}</span>
                </div>
              )}
              {book.primary_isbn && (
                <div>
                  <span className="block font-medium text-slate-500">{dict.bookDetail.isbnLabel}</span>
                  <span className="font-semibold text-slate-200">{book.primary_isbn}</span>
                </div>
              )}
            </div>
          )}

          {/* Linked Editions & Languages Section (Hidden if 0 distinct linked editions) */}
          {entry.editions && entry.editions.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-slate-800" data-testid="editions-languages-section">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Editions & Languages ({entry.editions.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {entry.editions.map((ed) => {
                  const edLang = formatLanguageName(ed.language, isTr);
                  return (
                    <div key={ed.id} className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-1">
                      <div className="flex items-center justify-between text-xs font-semibold text-white">
                        <span className="truncate">{ed.publisher || ed.title}</span>
                        {edLang && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-amber-400 font-mono">
                            {edLang}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {[
                          ed.publication_year ? `Year: ${ed.publication_year}` : null,
                          ed.primary_isbn ? `ISBN: ${ed.primary_isbn}` : null,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Description */}
          {book.description && isGenuineDescription(book.description) && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {dict.bookDetail.descriptionLabel}
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">{book.description}</p>
            </div>
          )}

          {/* Metadata & Cover Enrichment Button */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowEnrichModal(true)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 font-semibold text-xs rounded-xl border transition-all cursor-pointer shadow-sm ${
                hasCover && hasCoreMetadata
                  ? 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border-slate-800'
                  : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border-amber-500/30'
              }`}
              data-testid="find-metadata-button"
            >
              <Sparkles className="h-4 w-4" />
              <span>{metadataButtonLabel}</span>
            </button>
          </div>

          {/* Remove Button & Confirmation */}
          <div className="pt-4 border-t border-slate-800">
            {showRemoveConfirm ? (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 space-y-3" data-testid="remove-confirm-box">
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-red-400">{dict.bookDetail.removeConfirmTitle}</h4>
                  <p className="text-xs text-slate-400">{dict.bookDetail.removeConfirmMessage}</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleRemove}
                    disabled={removing}
                    className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 transition-colors"
                    data-testid="confirm-remove-button"
                  >
                    {removing && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>{dict.bookDetail.removeConfirmButton}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRemoveConfirm(false)}
                    disabled={removing}
                    className="rounded-xl border border-slate-800 px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
                  >
                    {dict.bookDetail.removeCancelButton}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowRemoveConfirm(true)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-red-400 hover:text-red-300 transition-colors cursor-pointer"
                data-testid="remove-book-button"
              >
                <Trash2 className="h-4 w-4" />
                <span>{dict.bookDetail.removeButton}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Enrich Metadata Modal */}
      <EnrichMetadataModal
        isOpen={showEnrichModal}
        onClose={() => setShowEnrichModal(false)}
        entryId={entry.id}
        dict={dict}
        onSuccess={() => {
          setMessage({ type: 'success', text: dict.bookDetail.enrichSuccess });
          router.refresh();
        }}
      />

      {/* Share Modal */}
      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title={shareData.title || displayTitle}
        text={shareData.text}
        url={shareData.url || (typeof window !== 'undefined' ? `${window.location.origin}/b/${entry.share_token || entry.id}` : '')}
        dict={dict}
      />
    </div>
  );
}
