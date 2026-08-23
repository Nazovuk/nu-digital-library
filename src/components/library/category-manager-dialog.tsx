'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/lib/utils/i18n';
import type { LibraryCategoryWithCount } from '@/lib/queries/library';
import {
  createCategoryAction,
  deleteCategoryAction,
  renameCategoryAction,
  type CategoryActionResult,
} from '@/lib/actions/categories';

interface CategoryManagerDialogProps {
  open: boolean;
  onClose: () => void;
  categories: LibraryCategoryWithCount[];
  dict: Dictionary;
  onCategoriesChange?: (categories: LibraryCategoryWithCount[]) => void;
}

function actionError(result: CategoryActionResult, dict: Dictionary) {
  return result.error === 'duplicate' ? dict.organization.duplicateError : dict.organization.genericError;
}

export function CategoryManagerDialog({ open, onClose, categories: initialCategories, dict, onCategoriesChange }: CategoryManagerDialogProps) {
  const router = useRouter();
  const searchParams = React.useMemo(() => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search), []);
  const [categories, setCategories] = React.useState(initialCategories);
  const [newName, setNewName] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingName, setEditingName] = React.useState('');
  const [deleteTarget, setDeleteTarget] = React.useState<LibraryCategoryWithCount | null>(null);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const createInputRef = React.useRef<HTMLInputElement>(null);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim() || pending) return;
    setPending(true);
    setError(null);
    setFeedback(null);
    const result = await createCategoryAction(newName);
    setPending(false);
    if (!result.success || !result.categoryId) {
      setError(actionError(result, dict));
      return;
    }
    const createdCategory = { id: result.categoryId!, name: newName.trim().replace(/\s+/g, ' '), normalized_name: newName.trim().toLowerCase(), usage_count: 0 };
    const nextCategories = [...categories, createdCategory].sort((a, b) => a.name.localeCompare(b.name));
    setCategories(nextCategories);
    onCategoriesChange?.(nextCategories);
    setNewName('');
    router.refresh();
  };

  const handleRename = async (category: LibraryCategoryWithCount) => {
    if (!editingName.trim() || pending) return;
    setPending(true);
    setError(null);
    setFeedback(null);
    const result = await renameCategoryAction(category.id, editingName);
    setPending(false);
    if (!result.success) {
      setError(result.error === 'duplicate' || result.error === 'invalid_input' ? actionError(result, dict) : dict.organization.categoryRenameError);
      return;
    }
    const displayName = editingName.trim().replace(/\s+/g, ' ');
    const nextCategories = categories.map((item) => item.id === category.id ? { ...item, name: displayName, normalized_name: displayName.toLowerCase() } : item).sort((a, b) => a.name.localeCompare(b.name));
    setCategories(nextCategories);
    onCategoriesChange?.(nextCategories);
    setEditingId(null);
    setEditingName('');
    setFeedback(dict.organization.categoryRenamed);
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget || pending) return;
    setPending(true);
    setError(null);
    setFeedback(null);
    const result = await deleteCategoryAction(deleteTarget.id);
    setPending(false);
    if (!result.success) {
      setError(dict.organization.categoryDeleteError);
      return;
    }
    const nextCategories = categories.filter((category) => category.id !== deleteTarget.id);
    setCategories(nextCategories);
    onCategoriesChange?.(nextCategories);
    if (searchParams.get('category') === deleteTarget.id) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('category');
      const query = params.toString();
      router.replace(`/library${query ? `?${query}` : ''}`);
    }
    setDeleteTarget(null);
    setFeedback(dict.organization.categoryDeleted);
    router.refresh();
  };

  return (
    <Dialog open={open} onClose={onClose} titleId="category-manager-title" descriptionId="category-manager-description" initialFocusRef={createInputRef} panelClassName="max-w-xl p-5 sm:p-6" testId="category-manager-dialog">
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 id="category-manager-title" className="text-xl font-semibold text-content">{dict.organization.manageCategories}</h2>
            <p id="category-manager-description" className="text-sm text-content-muted">{dict.organization.manageCategoriesDescription}</p>
          </div>
          <Button type="button" size="icon" variant="ghost" onClick={onClose} aria-label={dict.organization.cancel}><X className="h-4 w-4" aria-hidden="true" /></Button>
        </div>

        <form onSubmit={handleCreate} className="flex min-w-0 flex-col gap-2 min-[360px]:flex-row">
          <label className="min-w-0 flex-1">
            <span className="sr-only">{dict.organization.newCategoryPlaceholder}</span>
            <input ref={createInputRef} value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={60} placeholder={dict.organization.newCategoryPlaceholder} className="h-11 w-full rounded-control border border-line bg-app px-3 text-sm text-content" data-testid="new-category-input" />
          </label>
          <Button type="submit" disabled={pending || !newName.trim()} className="min-[360px]:shrink-0" data-testid="create-category-button"><Plus className="h-4 w-4" aria-hidden="true" />{dict.organization.createCategory}</Button>
        </form>

        {error && <p role="alert" className="rounded-control border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}
        {feedback && <p role="status" aria-live="polite" className="text-sm text-emerald-300">{feedback}</p>}

        <div className="space-y-2" data-testid="category-manager-list">
          {categories.length === 0 ? (
            <p className="rounded-control border border-dashed border-line p-5 text-center text-sm text-content-muted" data-testid="category-manager-empty">{dict.organization.emptyCategories}</p>
          ) : categories.map((category) => (
            <div key={category.id} className="rounded-control border border-line bg-app p-3">
              {editingId === category.id ? (
                <div className="flex min-w-0 flex-col gap-2 min-[360px]:flex-row">
                  <input value={editingName} onChange={(event) => setEditingName(event.target.value)} maxLength={60} aria-label={dict.organization.renameCategory} className="h-11 min-w-0 flex-1 rounded-control border border-line bg-surface px-3 text-sm text-content" />
                  <div className="flex gap-2">
                    <Button type="button" size="icon" variant="outline" onClick={() => handleRename(category)} disabled={pending} aria-label={dict.organization.saveRename}><Check className="h-4 w-4" aria-hidden="true" /></Button>
                    <Button type="button" size="icon" variant="ghost" onClick={() => setEditingId(null)} aria-label={dict.organization.cancel}><X className="h-4 w-4" aria-hidden="true" /></Button>
                  </div>
                </div>
              ) : (
                <div className="flex min-w-0 items-center gap-2">
                  <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold text-content">{category.name}</p><p className="text-xs text-content-muted">{dict.organization.usageCount.replace('{count}', String(category.usage_count))}</p></div>
                  <Button type="button" size="icon" variant="ghost" onClick={() => { setEditingId(category.id); setEditingName(category.name); }} aria-label={`${dict.organization.renameCategory}: ${category.name}`}><Pencil className="h-4 w-4" aria-hidden="true" /></Button>
                  <Button type="button" size="icon" variant="ghost" onClick={() => setDeleteTarget(category)} aria-label={`${dict.organization.deleteCategory}: ${category.name}`} className="text-rose-300"><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
                </div>
              )}
            </div>
          ))}
        </div>

        {deleteTarget && (
          <div className="space-y-3 rounded-control border border-rose-500/30 bg-rose-500/10 p-4" role="alertdialog" aria-labelledby="category-delete-title">
            <h3 id="category-delete-title" className="font-semibold text-rose-200">{deleteTarget.usage_count > 0 ? dict.organization.deleteConfirmNamed.replace('{name}', deleteTarget.name) : dict.organization.deleteConfirmUnusedNamed.replace('{name}', deleteTarget.name)}</h3>
            {deleteTarget.usage_count > 0 && <p className="text-sm text-content-secondary">{(deleteTarget.usage_count === 1 ? dict.organization.deleteConfirmAssignedOne : dict.organization.deleteConfirmAssignedMany.replace('{count}', String(deleteTarget.usage_count)))}</p>}
            <div className="flex flex-col gap-2 min-[360px]:flex-row">
              <Button type="button" variant="destructive" onClick={handleDelete} disabled={pending} data-testid="confirm-delete-category">{pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{dict.organization.confirmDelete}</Button>
              <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)} disabled={pending}>{dict.organization.cancel}</Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
