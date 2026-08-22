'use client';

import React, { useState } from 'react';
import { ChevronDown, Loader2, NotebookText, Pencil, Plus, Quote, Star, Trash2 } from 'lucide-react';
import {
  createPersonalNoteAction,
  createPersonalQuoteAction,
  deletePersonalNoteAction,
  deletePersonalQuoteAction,
  setPersonalRatingAction,
  updatePersonalNoteAction,
  updatePersonalQuoteAction,
} from '@/lib/actions/personal-book';
import { Button } from '@/components/ui/button';
import type { PersonalBookLayer, PersonalBookNote, PersonalBookQuote } from '@/lib/queries/library';
import type { Dictionary } from '@/lib/utils/i18n';

interface RatingControlProps {
  entryId: string;
  initialRating: number | null;
  dict: Dictionary;
}

export function PersonalRatingControl({ entryId, initialRating, dict }: RatingControlProps) {
  const [rating, setRating] = useState(initialRating);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const saveRating = async (nextRating: number | null) => {
    if (saving || nextRating === rating) return;
    setSaving(true);
    setError(false);
    const result = await setPersonalRatingAction(entryId, nextRating);
    setSaving(false);
    if (result.success) setRating(result.data?.rating ?? null);
    else setError(true);
  };

  return (
    <div className="space-y-2" data-testid="personal-rating-control" data-rating={rating ?? 'none'}>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-content-muted">
          {dict.personalBook.ratingLabel}
        </h3>
        {rating !== null && (
          <button
            type="button"
            onClick={() => saveRating(null)}
            disabled={saving}
            className="min-h-11 rounded-control px-2 text-xs font-medium text-content-secondary hover:text-content disabled:opacity-50"
            data-testid="clear-rating-button"
          >
            {dict.personalBook.clearRating}
          </button>
        )}
      </div>
      <div className="flex min-h-11 min-w-0 items-center gap-1" role="group" aria-label={dict.personalBook.ratingLabel}>
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            aria-label={dict.personalBook.setRating.replace('{rating}', String(value))}
            aria-pressed={rating === value}
            disabled={saving}
            onClick={() => saveRating(value)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-control text-content-muted transition-colors hover:bg-surface-elevated hover:text-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50"
            data-testid={`rating-${value}`}
          >
            <Star className={`h-5 w-5 ${rating !== null && value <= rating ? 'fill-action text-action' : ''}`} aria-hidden="true" />
          </button>
        ))}
        {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin text-content-muted" aria-hidden="true" />}
      </div>
      {error && <p role="alert" className="text-xs text-rose-300">{dict.personalBook.genericError}</p>}
    </div>
  );
}

type EditorKind = 'note' | 'quote';

interface PersonalAnnotationsSectionProps {
  entryId: string;
  initialLayer: PersonalBookLayer;
  dict: Dictionary;
}

export function PersonalAnnotationsSection({ entryId, initialLayer, dict }: PersonalAnnotationsSectionProps) {
  const [notes, setNotes] = useState(initialLayer.notes);
  const [quotes, setQuotes] = useState(initialLayer.quotes);
  const [notesOpen, setNotesOpen] = useState(false);
  const [quotesOpen, setQuotesOpen] = useState(false);
  const [editor, setEditor] = useState<{ kind: EditorKind; id?: string } | null>(null);
  const [body, setBody] = useState('');
  const [location, setLocation] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: EditorKind; id: string } | null>(null);
  const [error, setError] = useState(false);

  const openEditor = (kind: EditorKind, item?: PersonalBookNote | PersonalBookQuote) => {
    setEditor({ kind, id: item?.id });
    setError(false);
    if (kind === 'note') {
      setBody((item as PersonalBookNote | undefined)?.body || '');
      setLocation('');
    } else {
      const quote = item as PersonalBookQuote | undefined;
      setBody(quote?.quote_text || '');
      setLocation(quote?.location || '');
    }
  };

  const closeEditor = () => {
    setEditor(null);
    setBody('');
    setLocation('');
    setError(false);
  };

  const saveEditor = async () => {
    if (!editor || saving || !body.trim()) return;
    setSaving(true);
    setError(false);
    if (editor.kind === 'note') {
      const result = editor.id
        ? await updatePersonalNoteAction(entryId, editor.id, body)
        : await createPersonalNoteAction(entryId, body);
      if (result.success && result.data) {
        setNotes((current) => editor.id
          ? current.map((note) => note.id === editor.id ? result.data as PersonalBookNote : note)
          : [result.data as PersonalBookNote, ...current]);
        closeEditor();
      } else setError(true);
    } else {
      const result = editor.id
        ? await updatePersonalQuoteAction(entryId, editor.id, body, location)
        : await createPersonalQuoteAction(entryId, body, location);
      if (result.success && result.data) {
        setQuotes((current) => editor.id
          ? current.map((quote) => quote.id === editor.id ? result.data as PersonalBookQuote : quote)
          : [result.data as PersonalBookQuote, ...current]);
        closeEditor();
      } else setError(true);
    }
    setSaving(false);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || saving) return;
    setSaving(true);
    setError(false);
    const result = deleteTarget.kind === 'note'
      ? await deletePersonalNoteAction(entryId, deleteTarget.id)
      : await deletePersonalQuoteAction(entryId, deleteTarget.id);
    setSaving(false);
    if (result.success) {
      if (deleteTarget.kind === 'note') setNotes((current) => current.filter((item) => item.id !== deleteTarget.id));
      else setQuotes((current) => current.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
    } else setError(true);
  };

  const editorForm = editor ? (
    <div className="space-y-3 rounded-control border border-line bg-app p-3" data-testid={`${editor.kind}-editor`}>
      <label className="block space-y-2">
        <span className="text-xs font-medium text-content-secondary">
          {editor.kind === 'note' ? dict.personalBook.noteLabel : dict.personalBook.quoteLabel}
        </span>
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={editor.kind === 'note' ? 10000 : 5000}
          rows={editor.kind === 'note' ? 5 : 4}
          autoFocus
          className="w-full min-w-0 resize-y rounded-control border border-line-strong bg-surface px-3 py-2 text-sm text-content focus:border-focus focus:outline-none"
          placeholder={editor.kind === 'note' ? dict.personalBook.notePlaceholder : dict.personalBook.quotePlaceholder}
          data-testid={`${editor.kind}-body-input`}
        />
      </label>
      {editor.kind === 'quote' && (
        <label className="block space-y-2">
          <span className="text-xs font-medium text-content-secondary">{dict.personalBook.locationLabel}</span>
          <input
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            maxLength={200}
            className="h-11 w-full min-w-0 rounded-control border border-line-strong bg-surface px-3 text-sm text-content focus:border-focus focus:outline-none"
            placeholder={dict.personalBook.locationPlaceholder}
            data-testid="quote-location-input"
          />
        </label>
      )}
      {error && <p role="alert" className="text-xs text-rose-300">{dict.personalBook.genericError}</p>}
      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
        <Button type="button" onClick={saveEditor} disabled={saving || !body.trim()} data-testid={`${editor.kind}-save-button`}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {dict.personalBook.save}
        </Button>
        <Button type="button" variant="outline" onClick={closeEditor} disabled={saving}>{dict.personalBook.cancel}</Button>
      </div>
    </div>
  ) : null;

  const renderDeleteConfirm = (kind: EditorKind, id: string) => deleteTarget?.kind === kind && deleteTarget.id === id ? (
    <div className="mt-3 space-y-3 rounded-control border border-rose-500/30 bg-rose-500/10 p-3" data-testid={`${kind}-delete-confirm`}>
      <p className="text-sm text-rose-200">{dict.personalBook.confirmDeleteTitle}</p>
      <div className="grid grid-cols-1 gap-2 sm:flex">
        <Button type="button" variant="destructive" onClick={confirmDelete} disabled={saving}>{dict.personalBook.confirmDelete}</Button>
        <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)} disabled={saving}>{dict.personalBook.cancel}</Button>
      </div>
    </div>
  ) : null;

  return (
    <section aria-labelledby="personal-book-heading" className="space-y-4 border-t border-line pt-8" data-testid="personal-book-section">
      <div className="space-y-1">
        <h2 id="personal-book-heading" className="text-lg font-semibold text-content sm:text-xl">{dict.personalBook.title}</h2>
        <p className="text-xs leading-relaxed text-content-muted">{dict.personalBook.privateDescription}</p>
      </div>

      <div className="space-y-3">
        <button
          type="button"
          aria-expanded={notesOpen}
          aria-controls="personal-notes-panel"
          onClick={() => setNotesOpen((value) => !value)}
          className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-control border border-line bg-surface px-3 py-2 text-left hover:bg-surface-elevated"
          data-testid="notes-disclosure"
        >
          <span className="flex min-w-0 items-center gap-2 font-medium text-content"><NotebookText className="h-4 w-4 shrink-0" aria-hidden="true" />{dict.personalBook.notesTitle} <span className="text-xs text-content-muted">{notes.length}</span></span>
          <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${notesOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {notesOpen && (
          <div id="personal-notes-panel" className="space-y-3 rounded-control border border-line bg-surface p-3" data-testid="notes-panel">
            {!editor && <Button type="button" variant="outline" onClick={() => openEditor('note')}><Plus className="h-4 w-4" aria-hidden="true" />{dict.personalBook.addNote}</Button>}
            {editor?.kind === 'note' && editorForm}
            {notes.length === 0 && !editor && <p className="text-sm text-content-muted">{dict.personalBook.emptyNotes}</p>}
            <div className="space-y-3">
              {notes.map((note) => (
                <article key={note.id} className="min-w-0 rounded-control border border-line bg-app p-3" data-testid="personal-note">
                  <p className="whitespace-pre-wrap break-words text-sm leading-6 text-content-secondary">{note.body}</p>
                  <div className="mt-3 flex flex-wrap gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => openEditor('note', note)} aria-label={dict.personalBook.editNote}><Pencil className="h-4 w-4" aria-hidden="true" />{dict.personalBook.edit}</Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setDeleteTarget({ kind: 'note', id: note.id })} aria-label={dict.personalBook.deleteNote} className="text-rose-300"><Trash2 className="h-4 w-4" aria-hidden="true" />{dict.personalBook.delete}</Button>
                  </div>
                  {renderDeleteConfirm('note', note.id)}
                </article>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <button
          type="button"
          aria-expanded={quotesOpen}
          aria-controls="personal-quotes-panel"
          onClick={() => setQuotesOpen((value) => !value)}
          className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-control border border-line bg-surface px-3 py-2 text-left hover:bg-surface-elevated"
          data-testid="quotes-disclosure"
        >
          <span className="flex min-w-0 items-center gap-2 font-medium text-content"><Quote className="h-4 w-4 shrink-0" aria-hidden="true" />{dict.personalBook.quotesTitle} <span className="text-xs text-content-muted">{quotes.length}</span></span>
          <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${quotesOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {quotesOpen && (
          <div id="personal-quotes-panel" className="space-y-3 rounded-control border border-line bg-surface p-3" data-testid="quotes-panel">
            {!editor && <Button type="button" variant="outline" onClick={() => openEditor('quote')}><Plus className="h-4 w-4" aria-hidden="true" />{dict.personalBook.addQuote}</Button>}
            {editor?.kind === 'quote' && editorForm}
            {quotes.length === 0 && !editor && <p className="text-sm text-content-muted">{dict.personalBook.emptyQuotes}</p>}
            <div className="space-y-3">
              {quotes.map((quote) => (
                <article key={quote.id} className="min-w-0 rounded-control border border-line bg-app p-3" data-testid="personal-quote">
                  <blockquote className="whitespace-pre-wrap break-words text-sm italic leading-6 text-content-secondary">“{quote.quote_text}”</blockquote>
                  {quote.location && <p className="mt-2 break-words text-xs text-content-muted">{quote.location}</p>}
                  <div className="mt-3 flex flex-wrap gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => openEditor('quote', quote)} aria-label={dict.personalBook.editQuote}><Pencil className="h-4 w-4" aria-hidden="true" />{dict.personalBook.edit}</Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setDeleteTarget({ kind: 'quote', id: quote.id })} aria-label={dict.personalBook.deleteQuote} className="text-rose-300"><Trash2 className="h-4 w-4" aria-hidden="true" />{dict.personalBook.delete}</Button>
                  </div>
                  {renderDeleteConfirm('quote', quote.id)}
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
