import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { readSupabaseConfig } from '@/lib/supabase/config';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { safeNextPath } from '@/lib/links';

const OTP_TYPES: EmailOtpType[] = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'];

/**
 * Where links in Supabase Auth emails land (sign-up confirmation, password reset).
 * Handles both link styles: `?code=` (the default PKCE flow) and `?token_hash=&type=` (custom email templates).
 * On success the session cookie is set and the visitor continues to `next`, which must be a same-site path.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get('next'));
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}`, url.origin));

  if (!readSupabaseConfig().ok) return fail('not-configured');
  if (url.searchParams.get('error')) return fail('link-expired');

  const supabase = await createServerSupabaseClient();
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    // The code verifier lives in the browser that asked for the email; another browser cannot use the link.
    return fail('link-other-browser');
  }

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(type === 'recovery' ? '/reset-password' : next, url.origin));
  }

  return fail('link-expired');
}
