import React from 'react';
import { AlertTriangle, BookOpen, Loader2, Lock } from 'lucide-react';

interface PublicStateProps {
  variant: 'loading' | 'empty' | 'unavailable' | 'error';
  title: string;
  message?: string;
  action?: React.ReactNode;
  testId?: string;
}

export function PublicState({ variant, title, message, action, testId }: PublicStateProps) {
  const Icon = variant === 'loading' ? Loader2 : variant === 'unavailable' ? Lock : variant === 'error' ? AlertTriangle : BookOpen;
  return (
    <div className="mx-auto my-8 flex max-w-lg flex-col items-center rounded-panel border border-line bg-surface px-5 py-12 text-center shadow-card sm:my-12 sm:px-8" role={variant === 'error' ? 'alert' : variant === 'loading' ? 'status' : undefined} aria-live={variant === 'loading' ? 'polite' : undefined} data-testid={testId}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-card border border-line bg-surface-elevated text-action">
        <Icon className={`h-7 w-7 ${variant === 'loading' ? 'animate-spin' : ''}`} aria-hidden="true" />
      </div>
      <h1 className="text-xl font-semibold text-content sm:text-2xl">{title}</h1>
      {message && <p className="mt-2 max-w-md text-sm leading-relaxed text-content-muted">{message}</p>}
      {action && <div className="mt-5 w-full sm:w-auto">{action}</div>}
    </div>
  );
}
