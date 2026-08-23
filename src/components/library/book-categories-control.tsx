'use client';

import * as React from 'react';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CategoryManagerDialog } from './category-manager-dialog';
import type { Dictionary } from '@/lib/utils/i18n';
import type { LibraryCategory, LibraryCategoryWithCount } from '@/lib/queries/library';
import { createCategoryAction, setEntryCategoryAction } from '@/lib/actions/categories';

interface BookCategoriesControlProps {
  entryId: string;
  categories: LibraryCategoryWithCount[];
  assignedCategories: LibraryCategory[];
  dict: Dictionary;
}

export function BookCategoriesControl({ entryId, categories: initialCategories, assignedCategories, dict }: BookCategoriesControlProps) {
  const [categories, setCategories] = React.useState(initialCategories);
  const [assignedIds, setAssignedIds] = React.useState(() => new Set(assignedCategories.map((category) => category.id)));
  const [newName, setNewName] = React.useState('');
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showManager, setShowManager] = React.useState(false);

  const toggleCategory = async (categoryId: string) => {
    if (pendingId) return;
    const shouldAssign = !assignedIds.has(categoryId);
    setPendingId(categoryId);
    setMessage(null);
    const result = await setEntryCategoryAction(entryId, categoryId, shouldAssign);
    setPendingId(null);
    if (!result.success) {
      setMessage({ type: 'error', text: dict.organization.genericError });
      return;
    }
    setAssignedIds((current) => {
      const next = new Set(current);
      if (shouldAssign) next.add(categoryId);
      else next.delete(categoryId);
      return next;
    });
    setMessage({ type: 'success', text: dict.organization.assignmentUpdated });
  };

  const createAndAssign = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim() || pendingId) return;
    setPendingId('new');
    setMessage(null);
    const created = await createCategoryAction(newName);
    if (!created.success || !created.categoryId) {
      setPendingId(null);
      setMessage({ type: 'error', text: created.error === 'duplicate' ? dict.organization.duplicateError : dict.organization.genericError });
      return;
    }
    const assigned = await setEntryCategoryAction(entryId, created.categoryId, true);
    setPendingId(null);
    if (!assigned.success) {
      setMessage({ type: 'error', text: dict.organization.genericError });
      return;
    }
    const displayName = newName.trim().replace(/\s+/g, ' ');
    setCategories((current) => [...current, { id: created.categoryId!, name: displayName, normalized_name: displayName.toLowerCase(), usage_count: 1 }].sort((a, b) => a.name.localeCompare(b.name)));
    setAssignedIds((current) => new Set(current).add(created.categoryId!));
    setNewName('');
    setMessage({ type: 'success', text: dict.organization.assignmentUpdated });
  };

  return (
    <div className="space-y-3" data-testid="book-categories-control">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-content-muted">{dict.organization.categoriesForBook}</h3>
        <Button type="button" variant="ghost" onClick={() => setShowManager(true)} className="min-h-11 shrink-0 px-2 text-xs font-semibold text-content-muted hover:text-content" data-testid="book-manage-categories-button">{dict.organization.manageCategoriesShort}</Button>
      </div>
      <div>
        <p className="mt-1 text-xs text-content-muted">{dict.organization.categoriesForBookDescription}</p>
      </div>

      {categories.length > 0 ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label={dict.organization.categoriesForBook}>
          {categories.map((category) => {
            const assigned = assignedIds.has(category.id);
            return (
              <button key={category.id} type="button" aria-pressed={assigned} aria-label={assigned ? dict.organization.removeCategoryFromBook.replace('{category}', category.name) : dict.organization.assignCategoryToBook.replace('{category}', category.name)} onClick={() => toggleCategory(category.id)} disabled={pendingId !== null} className={`inline-flex min-h-11 items-center rounded-control border px-3 text-sm font-semibold transition-colors ${assigned ? 'border-action bg-action/10 text-action' : 'border-line bg-surface text-content-secondary hover:bg-surface-elevated'}`} data-testid={`book-category-${category.id}`}>
                {pendingId === category.id && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{category.name}</span>{assigned && <span className="ml-2 text-content-muted" aria-hidden="true">×</span>}
              </button>
            );
          })}
        </div>
      ) : <p className="text-sm text-content-muted" data-testid="book-categories-empty">{dict.organization.noAssignedCategories}</p>}

      <form onSubmit={createAndAssign} className="flex min-w-0 flex-col gap-2 min-[360px]:flex-row">
        <label className="min-w-0 flex-1"><span className="sr-only">{dict.organization.newCategoryPlaceholder}</span><input value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={60} placeholder={dict.organization.newCategoryPlaceholder} className="h-11 w-full rounded-control border border-line bg-surface px-3 text-sm text-content" data-testid="book-new-category-input" /></label>
        <Button type="submit" variant="outline" disabled={!newName.trim() || pendingId !== null} data-testid="book-create-category-button">{pendingId === 'new' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}{dict.organization.createCategory}</Button>
      </form>

      {message && <p role={message.type === 'error' ? 'alert' : 'status'} aria-live="polite" className={message.type === 'error' ? 'text-sm text-rose-300' : 'text-sm text-emerald-300'}>{message.text}</p>}
      <CategoryManagerDialog open={showManager} onClose={() => setShowManager(false)} categories={categories} onCategoriesChange={setCategories} dict={dict} />
    </div>
  );
}
