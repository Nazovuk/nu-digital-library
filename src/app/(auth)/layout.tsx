import React from 'react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-shell flex flex-col justify-between bg-app selection:bg-action/30">
      {children}
    </div>
  );
}
