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
      className={`w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] ${className}`}
    >
      {children}
    </div>
  );
}
