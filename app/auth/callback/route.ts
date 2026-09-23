import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase-server';

// `next` is attacker-controlled, and `${origin}${next}` with next="@evil.com"
// becomes https://site@evil.com. Only accept a same-origin path: a single
// leading slash (not `//` or `/\`, which browsers treat as protocol-relative).
function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return '/onboarding';
  }
  return next;
}

// Handles the link in Supabase's confirmation / magic-link / recovery emails.
// Supports both the PKCE `code` flow and the `token_hash` + `type` OTP flow,
// sets the session cookie, then sends the user into the app.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const next = safeNextPath(searchParams.get('next'));

  const supabase = await createSupabaseServerClient();

  let ok = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  }

  if (ok) {
    return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(
    `${origin}/login?error=${encodeURIComponent('Confirmation link is invalid or expired')}`
  );
}
