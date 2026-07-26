import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center space-y-4 px-4 text-center">
      <h2 className="text-3xl font-bold text-white">404 — Page Not Found</h2>
      <p className="max-w-md text-sm text-slate-400">
        The requested page does not exist in NU Digital Library.
      </p>
      <Link href="/" className={buttonVariants({ variant: 'default' })}>
        Return to Home
      </Link>
    </div>
  );
}
