import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { getPublicEnv } from '@/lib/validation/env';

/**
 * Sanitizes and validates the 'next' parameter to prevent Open Redirect vulnerabilities.
 * Strictly requires relative paths starting with a single '/' (e.g., /library, /profile).
 */
export function getSafeRedirectPath(nextParam: string | null): string {
  if (!nextParam) return '/library';

  const trimmed = nextParam.trim();
  if (
    trimmed.startsWith('/') &&
    !trimmed.startsWith('//') &&
    !trimmed.startsWith('/\\') &&
    !trimmed.includes(':\\') &&
    !trimmed.includes('://')
  ) {
    return trimmed;
  }

  return '/library';
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const type = requestUrl.searchParams.get('type') as EmailOtpType | null;
  const rawNext = requestUrl.searchParams.get('next');
  const safeNextPath = getSafeRedirectPath(rawNext);

  const cookieStore = await cookies();
  const env = getPublicEnv();

  // Create server-side Supabase client with proper cookie handling
  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Read-only cookie context safe catch
          }
        },
      },
    }
  );

  let verificationSuccess = false;

  // 1. Handle OTP Token Hash Flow (Email Confirmation / Magic Link / Recovery)
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) {
      verificationSuccess = true;
    }
  }
  // 2. Handle PKCE Authorization Code Exchange Flow
  else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      verificationSuccess = true;
    }
  }

  // Check current session state
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Scenario A: Verification succeeded
  if (verificationSuccess) {
    if (type === 'recovery') {
      return NextResponse.redirect(new URL('/reset-password', request.url));
    }

    if (user) {
      // Active session exists -> redirect safely to library or specified path
      return NextResponse.redirect(new URL(safeNextPath, request.url));
    } else {
      // Verified successfully, but project requires manual sign-in -> redirect with success query
      return NextResponse.redirect(new URL('/sign-in?verified=true', request.url));
    }
  }

  // Scenario B: Verification error / link expired or already consumed
  if (user) {
    // If user is already signed in, land on library safely
    return NextResponse.redirect(new URL('/library', request.url));
  }

  // Unauthenticated + verification error -> redirect to sign-in with controlled error state
  return NextResponse.redirect(
    new URL('/sign-in?error=invalid_verification_link', request.url)
  );
}
