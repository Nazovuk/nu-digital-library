import * as React from 'react';

interface AppPageContainerProps {
  children: React.ReactNode;
  className?: string;
  testId?: string;
}

export function AppPageContainer({ children, className = '', testId }: AppPageContainerProps) {
  return (
    <div
      data-testid={testId}
      className={`app-page-container space-y-[var(--ui-page-gap)] ${className}`}
    >
      {children}
    </div>
  );
}
