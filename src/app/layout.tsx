import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NU Digital Library — by Nazov Ventures',
  description:
    'An AI-assisted personal digital library to record, organize, and rediscover your books with zero entry friction.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark scroll-smooth">
      <body className="flex min-h-screen flex-col bg-slate-950 text-slate-100 antialiased selection:bg-amber-500/30 selection:text-amber-200">
        <div className="flex min-h-screen flex-col">{children}</div>
      </body>
    </html>
  );
}
