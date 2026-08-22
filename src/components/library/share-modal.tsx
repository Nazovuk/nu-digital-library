'use client';

import React, { useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Globe, Loader2, Lock, MessageCircle, Share2, Unlock, X } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';

type ShareMutationResult = { success: boolean; error?: string };

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  text: string;
  url: string;
  dict: Dictionary;
  shareKind?: 'book' | 'library';
  isShared?: boolean;
  onEnableSharing?: () => Promise<ShareMutationResult>;
  onDisableSharing?: () => Promise<ShareMutationResult>;
  settingsHref?: string;
}

export function ShareModal({
  isOpen,
  onClose,
  title,
  text,
  url,
  dict,
  shareKind = 'book',
  isShared,
  onEnableSharing,
  onDisableSharing,
  settingsHref,
}: ShareModalProps) {
  const [sharingOverride, setSharingOverride] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const sharingEnabled = sharingOverride ?? isShared ?? true;

  const handleClose = () => {
    if (isMutating) return;
    setSharingOverride(null);
    setCopied(false);
    setCopyFailed(false);
    setMutationError(null);
    setConfirmStop(false);
    onClose();
  };

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    setCopied(false);
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopyFailed(true);
    }
  };

  const handleEnable = async () => {
    if (!onEnableSharing || isMutating) return;
    setIsMutating(true);
    setMutationError(null);
    try {
      const result = await onEnableSharing();
      if (result.success) setSharingOverride(true);
      else setMutationError(result.error || dict.share.shareActionError);
    } catch {
      setMutationError(dict.share.shareActionError);
    } finally {
      setIsMutating(false);
    }
  };

  const handleDisable = async () => {
    if (!onDisableSharing || isMutating) return;
    setIsMutating(true);
    setMutationError(null);
    try {
      const result = await onDisableSharing();
      if (result.success) {
        setSharingOverride(false);
        setConfirmStop(false);
        setCopied(false);
      } else {
        setMutationError(result.error || dict.share.shareActionError);
      }
    } catch {
      setMutationError(dict.share.shareActionError);
    } finally {
      setIsMutating(false);
    }
  };

  const displayUrl = url.replace(/^https?:\/\//, '');
  const urlParts = displayUrl.split('/');
  const domainAndPath = urlParts.length > 2 ? `${urlParts[0]}/${urlParts[1]}/••••••••` : displayUrl;
  const fullShareMessage = text ? `${title}\n${text}` : title;
  const encodedUrl = encodeURIComponent(url);
  const encodedMessage = encodeURIComponent(fullShareMessage);
  const stateDescription = sharingEnabled
    ? shareKind === 'library' ? dict.share.librarySharedDescription : dict.share.bookSharedDescription
    : shareKind === 'library' ? dict.share.libraryPrivateDescription : dict.share.bookPrivateDescription;

  const shareLinks = [
    { name: dict.share.shareOnWhatsApp, icon: MessageCircle, href: `https://api.whatsapp.com/send?text=${encodedMessage}%0A%0A${encodedUrl}`, className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20', testId: 'share-whatsapp-link' },
    { name: dict.share.shareOnX, icon: Globe, href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(fullShareMessage)}&url=${encodedUrl}`, className: 'border-sky-500/30 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20', testId: 'share-x-link' },
    { name: dict.share.shareOnFacebook, icon: Share2, href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`, className: 'border-blue-500/30 bg-blue-500/10 text-blue-300 hover:bg-blue-500/20', testId: 'share-facebook-link' },
    { name: dict.share.shareOnLinkedIn, icon: Globe, href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`, className: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20', testId: 'share-linkedin-link' },
  ];

  return (
    <Dialog open={isOpen} onClose={handleClose} titleId={titleId} descriptionId={isShared !== undefined ? descriptionId : undefined} initialFocusRef={closeButtonRef} closeOnOverlay={!isMutating} testId="share-modal" panelClassName="max-w-md space-y-5 p-5 sm:p-6">
      <Button ref={closeButtonRef} type="button" variant="ghost" size="icon" onClick={handleClose} disabled={isMutating} className="absolute right-2 top-2 text-content-muted sm:right-3 sm:top-3" aria-label={dict.duplicateModal.closeButton} data-testid="close-share-modal-button">
        <X className="h-5 w-5" aria-hidden="true" />
      </Button>

      <div className="space-y-2 pr-10">
        <h2 id={titleId} className="flex items-center gap-2 text-lg font-bold text-content">
          <Share2 className="h-5 w-5 text-action" aria-hidden="true" />
          <span>{shareKind === 'library' ? dict.share.shareLibraryTitle : dict.share.shareBookTitle}</span>
        </h2>
        <p className="break-words text-sm font-medium text-content-secondary" data-testid="share-modal-title">{title}</p>
      </div>

      {isShared !== undefined && (
        <div className={`rounded-control border p-4 ${sharingEnabled ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-line bg-app'}`} data-testid="sharing-state" data-state={sharingEnabled ? 'shared' : 'private'}>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-content">
            {sharingEnabled ? <Unlock className="h-4 w-4 text-emerald-300" aria-hidden="true" /> : <Lock className="h-4 w-4 text-content-muted" aria-hidden="true" />}
            {sharingEnabled ? dict.share.sharedStateLabel : dict.share.privateStateLabel}
          </div>
          <p id={descriptionId} className="text-xs leading-relaxed text-content-muted">{stateDescription}</p>
        </div>
      )}

      {!sharingEnabled && (
        <div className="space-y-3">
          {onEnableSharing && (
            <Button type="button" onClick={handleEnable} disabled={isMutating} className="w-full" data-testid="enable-sharing-button">
              {isMutating && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {dict.share.enableBookButton}
            </Button>
          )}
          {settingsHref && (
            <Link href={settingsHref} onClick={handleClose} className="inline-flex min-h-11 w-full items-center justify-center rounded-control bg-action px-4 text-sm font-semibold text-action-foreground transition-colors hover:bg-action-hover" data-testid="open-sharing-settings-link">
              {dict.share.openSharingSettings}
            </Link>
          )}
        </div>
      )}

      {sharingEnabled && (
        <>
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-content-muted">{dict.share.copyLinkButton}</span>
            <div className="flex min-w-0 flex-col gap-2 rounded-control border border-line bg-app p-2 sm:flex-row sm:items-center">
              <span className="min-w-0 flex-1 break-all px-1 text-xs font-mono text-content-secondary sm:truncate" title={url} data-testid="masked-share-url">{domainAndPath}</span>
              <Button type="button" size="sm" onClick={handleCopyLink} className="w-full sm:w-auto" data-testid="copy-share-link-button">
                {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                <span>{copied ? dict.share.linkCopiedToast : dict.share.copyLinkButton}</span>
              </Button>
            </div>
            <p className={`min-h-4 text-xs font-medium ${copyFailed ? 'text-rose-300' : 'text-emerald-300'}`} aria-live="polite" data-testid="copy-feedback">
              {copyFailed ? dict.share.copyError : copied ? dict.share.linkCopiedToast : ''}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {shareLinks.map((item) => {
              const Icon = item.icon;
              return (
                <a key={item.name} href={item.href} target="_blank" rel="noopener noreferrer" data-testid={item.testId} className={`flex min-h-11 items-center justify-center gap-2 rounded-control border p-3 text-xs font-semibold transition-colors ${item.className}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" /><span>{item.name}</span>
                </a>
              );
            })}
          </div>

          {onDisableSharing && (
            <div className="border-t border-line pt-4">
              {confirmStop ? (
                <div className="space-y-3 rounded-control border border-rose-500/30 bg-rose-500/10 p-3" data-testid="stop-sharing-confirmation">
                  <div className="space-y-1"><h3 className="text-sm font-semibold text-rose-200">{dict.share.stopSharingConfirmTitle}</h3><p className="text-xs leading-relaxed text-content-muted">{dict.share.stopSharingBookConfirmMessage}</p></div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Button type="button" variant="destructive" onClick={handleDisable} disabled={isMutating} data-testid="confirm-disable-sharing-button">{isMutating && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{dict.share.stopSharingConfirmButton}</Button>
                    <Button type="button" variant="outline" onClick={() => setConfirmStop(false)} disabled={isMutating}>{dict.share.cancelButton}</Button>
                  </div>
                </div>
              ) : (
                <Button type="button" variant="ghost" onClick={() => setConfirmStop(true)} className="text-rose-300 hover:text-rose-200" data-testid="disable-sharing-button">{dict.share.stopSharingButton}</Button>
              )}
            </div>
          )}
        </>
      )}

      {(mutationError || copyFailed) && <p role="alert" className="text-xs text-rose-300">{mutationError || dict.share.copyError}</p>}
    </Dialog>
  );
}
