import 'server-only';
import { headers } from 'next/headers';

/**
 * The site's own origin, for links inside emails (confirmation, password reset). NEXT_PUBLIC_SITE_URL wins when set;
 * otherwise it comes from the request. Either way Supabase only follows redirect URLs on the project's allow list
 * (Authentication > URL Configuration), so a forged Host header cannot redirect anyone elsewhere.
 */
export async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fall through to the request's origin.
    }
  }
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = h.get('x-forwarded-proto') ?? (local ? 'http' : 'https');
  return `${proto}://${host}`;
}
