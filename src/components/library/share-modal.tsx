'use client';

import React, { useId, useRef, useState } from 'react';
import { X, Copy, Check, Share2, MessageCircle, Globe } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  text: string;
  url: string;
  dict: Dictionary;
}

export function ShareModal({ isOpen, onClose, title, text, url, dict }: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // Fallback for clipboard write
    }
  };

  const displayUrl = url.replace(/^https?:\/\//, '');
  const urlParts = displayUrl.split('/');
  const domainAndPath = urlParts.length > 2 ? `${urlParts[0]}/${urlParts[1]}/••••••••` : displayUrl;

  const fullShareMessage = text ? `${title}\n${text}` : title;
  const encodedUrl = encodeURIComponent(url);
  const encodedMessage = encodeURIComponent(fullShareMessage);

  const shareLinks = [
    {
      name: dict.share.shareOnWhatsApp,
      icon: MessageCircle,
      href: `https://api.whatsapp.com/send?text=${encodedMessage}%0A%0A${encodedUrl}`,
      bgColor: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20',
      testId: 'share-whatsapp-link',
    },
    {
      name: dict.share.shareOnX,
      icon: Globe,
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(fullShareMessage)}&url=${encodedUrl}`,
      bgColor: 'bg-sky-500/10 border-sky-500/30 text-sky-400 hover:bg-sky-500/20',
      testId: 'share-x-link',
    },
    {
      name: dict.share.shareOnFacebook,
      icon: Share2,
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      bgColor: 'bg-blue-500/10 border-blue-500/30 text-blue-400 hover:bg-blue-500/20',
      testId: 'share-facebook-link',
    },
    {
      name: dict.share.shareOnLinkedIn,
      icon: Globe,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      bgColor: 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/20',
      testId: 'share-linkedin-link',
    },
  ];

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      titleId={titleId}
      initialFocusRef={closeButtonRef}
      testId="share-modal"
      panelClassName="max-w-md space-y-6 p-6"
    >
        <Button
          ref={closeButtonRef}
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="absolute right-3 top-3 text-content-muted"
          aria-label={dict.duplicateModal.closeButton}
          data-testid="close-share-modal-button"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </Button>

        <div className="space-y-1">
          <h3 id={titleId} className="flex items-center gap-2 pr-10 text-lg font-bold text-content">
            <Share2 className="h-5 w-5 text-action" aria-hidden="true" />
            <span>{dict.share.shareMenuTitle}</span>
          </h3>
          <p className="text-xs text-slate-400 truncate" data-testid="share-modal-title">{title}</p>
        </div>

        {/* Copy Link Bar */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
            {dict.share.copyLinkButton}
          </label>
          <div className="flex items-center gap-2 rounded-control border border-line bg-app p-1.5">
            <div className="flex-1 px-2 text-xs font-mono text-slate-300 truncate" title={url} data-testid="masked-share-url">
              {domainAndPath}
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleCopyLink}
              className="flex-shrink-0"
              data-testid="copy-share-link-button"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>{dict.share.linkCopiedToast}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{dict.share.copyLinkButton}</span>
                </>
              )}
            </Button>
          </div>
          {copied && (
            <p className="text-xs text-emerald-400 font-medium" data-testid="copied-toast">
              {dict.share.linkCopiedToast}
            </p>
          )}
        </div>

        {/* Social Share Grid */}
        <div className="grid grid-cols-2 gap-3 pt-2">
          {shareLinks.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.name}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={item.testId}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-control border p-3 text-xs font-semibold transition-colors ${item.bgColor}`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.name}</span>
              </a>
            );
          })}
        </div>
    </Dialog>
  );
}
