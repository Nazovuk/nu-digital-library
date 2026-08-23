'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Upload, X, Loader2, Barcode } from 'lucide-react';
import Link from 'next/link';
import { addBookToLibrary } from '@/lib/actions/library';
import { StatusSelector } from '@/components/library/status-selector';
import { preprocessCoverImage } from '@/lib/services/ocr/image-preprocessing';
import type { Dictionary } from '@/lib/utils/i18n';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];

interface AddBookFormProps {
  dict: Dictionary;
  initialIsbn?: string | null;
}

export function AddBookForm({ dict, initialIsbn }: AddBookFormProps) {
  const router = useRouter();

  let searchParamsIsbn = '';
  try {
    const searchParams = useSearchParams();
    searchParamsIsbn = searchParams?.get('isbn') || '';
  } catch {
    // Fallback if searchParams context is unavailable
  }
  const preservedIsbn = initialIsbn || searchParamsIsbn || '';

  const [title, setTitle] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [status, setStatus] = useState<BookStatus>('want_to_read');
  const [publicationYear, setPublicationYear] = useState('');
  const [isbn, setIsbn] = useState(preservedIsbn);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [isPreprocessing, setIsPreprocessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);

    // HEIC/HEIF or unsupported type detection
    const filename = file.name.toLowerCase();
    const isHeic = filename.endsWith('.heic') || filename.endsWith('.heif') || file.type.includes('heic') || file.type.includes('heif');

    if (isHeic) {
      setError(dict.addBook.unsupportedFormat);
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (file.type && !allowedTypes.includes(file.type)) {
      setError(dict.addBook.unsupportedFormat);
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setError(dict.addBook.imageTooLarge);
      return;
    }

    setIsPreprocessing(true);

    try {
      // Preprocess, rotate EXIF, and compress image to max 1200px JPEG (<300KB)
      const res = await preprocessCoverImage(file, { maxDimension: 1200 });
      const processedFile = new File([res.blob], 'cover.jpg', { type: 'image/jpeg' });

      if (coverPreviewUrl) {
        URL.revokeObjectURL(coverPreviewUrl);
      }

      setCoverFile(processedFile);
      setCoverPreviewUrl(res.dataUrl);
    } catch {
      setError(dict.addBook.unsupportedFormat);
      setCoverFile(null);
      setCoverPreviewUrl(null);
    } finally {
      setIsPreprocessing(false);
    }
  };

  const handleRemoveCover = () => {
    setCoverFile(null);
    if (coverPreviewUrl) {
      URL.revokeObjectURL(coverPreviewUrl);
      setCoverPreviewUrl(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || isPreprocessing) return;
    setError(null);

    if (!title.trim()) {
      setError(dict.addBook.validationTitleRequired);
      return;
    }
    if (!authorName.trim()) {
      setError(dict.addBook.validationAuthorRequired);
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('authorName', authorName.trim());
      formData.append('status', status);
      if (publicationYear.trim()) {
        formData.append('publicationYear', publicationYear.trim());
      }
      if (isbn.trim()) {
        formData.append('isbn', isbn.trim());
      }
      if (coverFile) {
        formData.append('cover', coverFile);
      }

      const res = await addBookToLibrary(formData);

      if (!res.ok) {
        let displayError = dict.addBook.errorMessage;
        const addBookDict = dict.addBook as Record<string, string>;
        if (res.messageKey && addBookDict[res.messageKey]) {
          displayError = addBookDict[res.messageKey];
        } else if (res.messageKey && res.messageKey.includes('.')) {
          displayError = res.messageKey;
        }
        setError(displayError);
        setLoading(false);
        return;
      }

      router.push('/library');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
      setError(msg);
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" data-testid="add-book-form">
      {error && (
        <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/30 p-4 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Scanned ISBN Badge if Preserved */}
      {isbn && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs font-semibold text-amber-300">
          <Barcode className="w-4 h-4 flex-shrink-0 text-amber-400" />
          <span className="break-all">{dict.addBook.preservedIsbn}: {isbn}</span>
        </div>
      )}

      <fieldset className="space-y-5">
        <legend className="mb-3 text-sm font-bold text-content">{dict.addBook.requiredDetailsTitle}</legend>
      <div className="space-y-2">
        <label htmlFor="manual-book-title" className="block text-sm font-semibold text-slate-200">
          {dict.addBook.titleLabel} <span className="text-amber-500">*</span>
        </label>
        <input
          type="text"
          id="manual-book-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={dict.addBook.titlePlaceholder}
          required
          disabled={loading}
          className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-amber-500/40 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          data-testid="title-input"
        />
      </div>

      {/* Author Name */}
      <div className="space-y-2">
        <label htmlFor="manual-book-author" className="block text-sm font-semibold text-slate-200">
          {dict.addBook.authorLabel} <span className="text-amber-500">*</span>
        </label>
        <input
          type="text"
          id="manual-book-author"
          value={authorName}
          onChange={(e) => setAuthorName(e.target.value)}
          placeholder={dict.addBook.authorPlaceholder}
          required
          disabled={loading}
          className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-amber-500/40 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          data-testid="author-input"
        />
      </div>
      </fieldset>

      {/* Status Selector */}
      <div className="space-y-2">
        <p className="block text-sm font-semibold text-slate-200">
          {dict.addBook.statusLabel}
        </p>
        <div>
          <StatusSelector value={status} onChange={setStatus} dict={dict} disabled={loading} />
        </div>
      </div>

      <fieldset className="space-y-5 border-t border-line pt-5">
        <legend className="pr-3 text-sm font-bold text-content">{dict.addBook.optionalDetailsTitle}</legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="manual-publication-year" className="block text-sm font-semibold text-slate-200">
            {dict.addBook.publicationYearLabel}
          </label>
          <input
            type="number"
            id="manual-publication-year"
            value={publicationYear}
            onChange={(e) => setPublicationYear(e.target.value)}
            placeholder={dict.addBook.publicationYearPlaceholder}
            min="1000"
            max="2100"
            disabled={loading}
            className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-amber-500/40 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            data-testid="publication-year-input"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="manual-isbn" className="block text-sm font-semibold text-slate-200">
            {dict.addBook.isbnLabel}
          </label>
          <input
            type="text"
            id="manual-isbn"
            value={isbn}
            onChange={(e) => setIsbn(e.target.value)}
            placeholder={dict.addBook.isbnPlaceholder}
            disabled={loading}
            className="w-full rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-amber-500/40 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            data-testid="isbn-input"
          />
        </div>
      </div>

      {/* Cover Image Upload */}
      <div className="space-y-2">
        <p className="block text-sm font-semibold text-slate-200">
          {dict.addBook.coverLabel}
        </p>

        {coverPreviewUrl ? (
          <div className="relative aspect-[2/3] w-36 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-md">
            {/* Local upload preview may be a blob/data URL and is not optimizer-compatible. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverPreviewUrl} alt={dict.addBook.coverLabel} className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={handleRemoveCover}
              disabled={loading}
              className="absolute top-2 right-2 rounded-full bg-slate-950/80 p-1.5 text-slate-300 hover:text-white transition-colors"
              aria-label={dict.addBook.removeCoverLabel}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3 text-sm font-semibold text-slate-300 hover:border-slate-700 hover:text-white transition-colors cursor-pointer">
              <Upload className="h-4 w-4 text-amber-500" />
              <span>{dict.addBook.coverUploadButton}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                disabled={loading}
                className="hidden"
                data-testid="cover-file-input"
              />
            </label>
            <span className="text-xs text-slate-500">{dict.addBook.coverFormatHint}</span>
          </div>
        )}
      </div>
      </fieldset>

      {/* Actions */}
      <div className="flex flex-col gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50 cursor-pointer sm:w-auto"
          data-testid="submit-button"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{loading ? dict.addBook.submittingButton : dict.addBook.submitButton}</span>
        </button>

        <Link
          href="/library"
          className="px-4 py-3 text-sm font-semibold text-slate-400 hover:text-slate-200 transition-colors"
        >
          {dict.bookDetail.readDateCancel}
        </Link>
      </div>
    </form>
  );
}
