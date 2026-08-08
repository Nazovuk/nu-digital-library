'use client';

import React, { useState, useEffect } from 'react';
import { X, Copy, Check, Share2, MessageCircle, Globe } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';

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

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      data-testid="share-modal"
    >
      <div
        className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Close"
          data-testid="close-share-modal-button"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Share2 className="w-5 h-5 text-amber-500" />
            <span>{dict.share.shareMenuTitle}</span>
          </h3>
          <p className="text-xs text-slate-400 truncate" data-testid="share-modal-title">{title}</p>
        </div>

        {/* Copy Link Bar */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
            {dict.share.copyLinkButton}
          </label>
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-1.5">
            <div className="flex-1 px-2 text-xs font-mono text-slate-300 truncate" title={url} data-testid="masked-share-url">
              {domainAndPath}
            </div>
            <button
              onClick={handleCopyLink}
              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-all flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
              data-testid="copy-share-link-button"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{dict.share.copyLinkButton}</span>
                </>
              )}
            </button>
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
                className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-semibold transition-all ${item.bgColor}`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.name}</span>
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
