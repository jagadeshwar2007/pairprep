import type { NextRequest } from 'next/server';
import { refreshSession } from '@/lib/supabase/session';

export async function proxy(request: NextRequest) {
  return refreshSession(request);
}

export const config = {
  // Skip static assets and image optimisation. Everything else passes straight through unless a session cookie exists.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|pdf|ico)$).*)'],
};
