import Link from 'next/link';
import { ShieldCheck, Database, Layers, CheckCircle2, Server } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';

export default function HomePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      {/* Hero Section */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <Badge variant="default" className="px-3 py-1 text-xs">
          Phase 1 — Foundation & Cloud Setup
        </Badge>
        <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
          NU Digital Library
        </h1>
        <p className="text-sm font-medium tracking-wide text-slate-400 uppercase">
          by Nazov Ventures
        </p>
        <p className="text-base text-slate-300 sm:text-lg leading-relaxed pt-2">
          Your personal zero-entry digital bookshelf. Effortless collection management
          focused strictly on the books you have read, are reading, or want to read.
        </p>
      </div>

      {/* Single-Status Workflow Pillar Preview */}
      <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
        <div className="rounded-lg border border-emerald-900/40 bg-emerald-950/20 p-4 text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Status 1
          </span>
          <h2 className="text-base font-bold text-white mt-1">Read</h2>
          <p className="text-xs text-slate-400 mt-1">Completed readings</p>
        </div>
        <div className="rounded-lg border border-teal-900/40 bg-teal-950/20 p-4 text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-teal-400">
            Status 2
          </span>
          <h2 className="text-base font-bold text-white mt-1">Reading</h2>
          <p className="text-xs text-slate-400 mt-1">Currently active title</p>
        </div>
        <div className="rounded-lg border border-cyan-900/40 bg-cyan-950/20 p-4 text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Status 3
          </span>
          <h2 className="text-base font-bold text-white mt-1">Want to Read</h2>
          <p className="text-xs text-slate-400 mt-1">Future wishlist</p>
        </div>
      </div>

      {/* System Architecture Readiness Cards */}
      <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Layers className="h-5 w-5 text-emerald-400" /> Framework & Stack
              </CardTitle>

              <Badge variant="success">Verified</Badge>
            </div>
            <CardDescription>
              Next.js 16 (App Router) with React 19 & TypeScript Strict Mode
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-slate-400 space-y-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Tailwind CSS design tokens & components</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>English / Turkish i18n architecture</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Light and Dark mode accessibility</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Database className="h-5 w-5 text-emerald-400" /> Database & RLS
              </CardTitle>
              <Badge variant="success">Active</Badge>
            </div>
            <CardDescription>
              Supabase PostgreSQL with Row Level Security
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-slate-400 space-y-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Profiles schema & trigger functions</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Strict owner-only profile RLS policies</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Type-safe generated database interfaces</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-400" /> Environment & Security
              </CardTitle>
              <Badge variant="success">Protected</Badge>
            </div>
            <CardDescription>
              Typed Zod environment validation & secret isolation
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-slate-400 space-y-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Server-only service role isolation</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Public client / server client separation</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Safe /api/health monitoring route</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Action / Health Verification Link */}
      <div className="mt-12 text-center">
        <Link
          href="/api/health"
          target="_blank"
          className={buttonVariants({ variant: 'outline' })}
        >
          <Server className="h-4 w-4 text-emerald-400 mr-2" /> Verify API Health Endpoint
        </Link>
      </div>
    </div>
  );
}
