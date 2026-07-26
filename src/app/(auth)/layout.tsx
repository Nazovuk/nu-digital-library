import React from 'react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-6 md:p-8 selection:bg-amber-500/30">
      {children}
    </div>
  );
}
