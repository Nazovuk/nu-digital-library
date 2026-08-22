'use client';

import * as React from 'react';
import { FolderPlus, FolderMinus, Loader2, X } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/lib/utils/i18n';
import type { LibraryCategoryWithCount } from '@/lib/queries/library';
import type { BulkLibraryAction } from '@/lib/actions/library';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];

export type BulkOrganizeSelection = {
  action: Exclude<BulkLibraryAction, 'delete'>;
  categoryId?: string;
  status?: BookStatus;
};

interface BulkOrganizeDialogProps {
  open: boolean;
  onClose: () => void;
  selectedCount: number;
  categories: LibraryCategoryWithCount[];
  dict: Dictionary;
  onApply: (selection: BulkOrganizeSelection) => Promise<boolean>;
}

export function BulkOrganizeDialog({
  open,
  onClose,
  selectedCount,
  categories,
  dict,
  onApply,
}: BulkOrganizeDialogProps) {
  const [categoryId, setCategoryId] = React.useState('');
  const [pendingAction, setPendingAction] = React.useState<string | null>(null);
  const categorySelectRef = React.useRef<HTMLSelectElement>(null);

  const apply = async (selection: BulkOrganizeSelection) => {
    if (pendingAction) return;
    const actionKey = selection.status ?? selection.action;
    setPendingAction(actionKey);
    await onApply(selection);
    setPendingAction(null);
    onClose();
  };

  const statusOptions: Array<{ value: BookStatus; label: string }> = [
    { value: 'want_to_read', label: dict.status.wantToRead },
    { value: 'reading', label: dict.status.reading },
    { value: 'read', label: dict.status.read },
    { value: 'to_buy', label: dict.status.toBuy },
  ];

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!pendingAction) onClose();
      }}
      titleId="bulk-organize-title"
      descriptionId="bulk-organize-description"
      initialFocusRef={categorySelectRef}
      panelClassName="max-w-lg p-4 sm:p-6"
      testId="bulk-organize-dialog"
    >
      <div className="space-y-5">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 id="bulk-organize-title" className="text-xl font-semibold text-content">
              {dict.organization.bulkOrganizeTitle}
            </h2>
            <p id="bulk-organize-description" className="text-sm text-content-muted">
              {dict.organization.bulkOrganizeDescription.replace('{count}', String(selectedCount))}
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={onClose}
            disabled={Boolean(pendingAction)}
            aria-label={dict.organization.cancel}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <section className="space-y-3" aria-labelledby="bulk-category-heading">
          <h3 id="bulk-category-heading" className="text-sm font-semibold text-content">
            {dict.organization.categoryLabel}
          </h3>
          {categories.length > 0 ? (
            <>
              <label className="block min-w-0">
                <span className="sr-only">{dict.organization.chooseCategory}</span>
                <select
                  ref={categorySelectRef}
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  disabled={Boolean(pendingAction)}
                  className="h-11 w-full min-w-0 rounded-control border border-line bg-app px-3 text-sm text-content"
                  data-testid="bulk-category-select"
                >
                  <option value="">{dict.organization.chooseCategory}</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                <Button
                  type="button"
                  onClick={() => apply({ action: 'add_category', categoryId })}
                  disabled={!categoryId || Boolean(pendingAction)}
                  data-testid="bulk-add-category-button"
                  className="min-w-0"
                >
                  {pendingAction === 'add_category' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FolderPlus className="h-4 w-4" aria-hidden="true" />}
                  <span className="truncate">{dict.organization.addCategoryToSelected}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => apply({ action: 'remove_category', categoryId })}
                  disabled={!categoryId || Boolean(pendingAction)}
                  data-testid="bulk-remove-category-button"
                  className="min-w-0"
                >
                  {pendingAction === 'remove_category' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FolderMinus className="h-4 w-4" aria-hidden="true" />}
                  <span className="truncate">{dict.organization.removeCategoryFromSelected}</span>
                </Button>
              </div>
            </>
          ) : (
            <p className="rounded-control border border-dashed border-line p-3 text-sm text-content-muted" data-testid="bulk-no-categories">
              {dict.organization.noCategoriesForBulk}
            </p>
          )}
        </section>

        <section className="space-y-3 border-t border-line pt-4" aria-labelledby="bulk-status-heading">
          <h3 id="bulk-status-heading" className="text-sm font-semibold text-content">
            {dict.organization.changeSelectedStatus}
          </h3>
          <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2" data-testid="bulk-status-actions">
            {statusOptions.map((option) => (
              <Button
                key={option.value}
                type="button"
                variant="outline"
                onClick={() => apply({ action: 'change_status', status: option.value })}
                disabled={Boolean(pendingAction)}
                data-testid={`bulk-status-${option.value}`}
                className="justify-start"
              >
                {pendingAction === option.value && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {option.label}
              </Button>
            ))}
          </div>
        </section>
      </div>
    </Dialog>
  );
}
