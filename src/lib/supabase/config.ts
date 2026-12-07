/**
 * Reads and validates the two public Supabase settings. Pure (takes the values as arguments) so it can be tested.
 *
 * Only NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are used. The publishable key is designed to
 * be public: it identifies the project and every request is still limited by Row Level Security. No secret
 * (service-role) key is read anywhere in this app, and none should ever be given a NEXT_PUBLIC_ name.
 */
export interface SupabaseConfig {
  url: string;
  publishableKey: string;
}

export type SupabaseConfigResult = { ok: true; config: SupabaseConfig } | { ok: false; problems: string[] };

export function parseSupabaseConfig(values: { url?: string; publishableKey?: string }): SupabaseConfigResult {
  const problems: string[] = [];
  const url = values.url?.trim() ?? '';
  const publishableKey = values.publishableKey?.trim() ?? '';

  if (!url) {
    problems.push('NEXT_PUBLIC_SUPABASE_URL is not set.');
  } else {
    try {
      const parsed = new URL(url);
      const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) {
        problems.push('NEXT_PUBLIC_SUPABASE_URL must start with https:// (http:// is allowed only for localhost).');
      }
    } catch {
      problems.push('NEXT_PUBLIC_SUPABASE_URL is not a valid URL.');
    }
  }

  if (!publishableKey) {
    problems.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set.');
  } else if (/service[_-]?role/i.test(publishableKey) || publishableKey.startsWith('sb_secret_')) {
    // Refuse to ship a secret key to the browser, whatever it happens to be called.
    problems.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY looks like a secret key. Use the publishable (anon) key only.');
  } else if (publishableKey.length < 20) {
    problems.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY looks too short to be a key.');
  }

  return problems.length > 0 ? { ok: false, problems } : { ok: true, config: { url, publishableKey } };
}

/**
 * Reads the settings from the environment. The references must be written out in full: Next.js replaces
 * `process.env.NEXT_PUBLIC_*` at build time only when they appear literally.
 */
export function readSupabaseConfig(): SupabaseConfigResult {
  return parseSupabaseConfig({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

/** Same as readSupabaseConfig but throws, with the reasons (never the values). */
export function requireSupabaseConfig(): SupabaseConfig {
  const result = readSupabaseConfig();
  if (!result.ok) throw new Error(`Supabase is not configured: ${result.problems.join(' ')}`);
  return result.config;
}
