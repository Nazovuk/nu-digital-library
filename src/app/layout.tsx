import type { Metadata, Viewport } from 'next';
import { getAppLocale } from '@/lib/utils/locale-server';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#020617',
};

export const metadata: Metadata = {
  title: 'NU Digital Library — by Nazov Ventures',
  description:
    'An AI-assisted personal digital library to record, organize, and rediscover your books with zero entry friction.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NU Library',
  },
  formatDetection: {
    telephone: false,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getAppLocale();

  return (
    <html lang={locale} className="dark scroll-smooth">
      <body className="flex min-h-screen flex-col bg-slate-950 text-slate-100 antialiased selection:bg-amber-500/30 selection:text-amber-200">
        <div className="flex min-h-screen flex-col">{children}</div>
      </body>
    </html>
  );
}
