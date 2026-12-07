import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { SUBJECTS } from '@/data/academicData';
import { createPublicSupabaseClient } from '@/lib/supabase/public';
import { isUuid } from '@/lib/ids';
import { ANONYMOUS_CONTRIBUTOR, PUBLIC_RESOURCE_COLUMNS, toResourceItem } from '@/lib/supabase/resources';
import type { PublicResourceRow } from '@/lib/supabase/types';
import type { ResourceItem } from '@/types';

/**
 * The public library, read with the anonymous client and cached for a few minutes. Publishing or taking a resource
 * down calls `updateTag(LIBRARY_TAG)` so the change shows immediately.
 *
 * Failures never throw: the page shows "not connected" or "unavailable" instead of an error screen, and never falls
 * back to placeholder data.
 */
export const LIBRARY_TAG = 'resources';

/** Upper bound on one library read. Enough for the current catalog; paginate when the library outgrows it. */
export const LIBRARY_LIMIT = 1000;

export type { LibraryStatus } from './libraryStatus';
import type { LibraryStatus } from './libraryStatus';

export interface LibraryResult {
  status: LibraryStatus;
  resources: ResourceItem[];
}

export async function getPublishedLibrary(): Promise<LibraryResult> {
  'use cache';
  cacheLife('minutes');
  cacheTag(LIBRARY_TAG);

  const client = createPublicSupabaseClient();
  if (!client) return { status: 'not-configured', resources: [] };

  try {
    const { data, error } = await client
      .from('resources')
      .select(PUBLIC_RESOURCE_COLUMNS)
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .range(0, LIBRARY_LIMIT - 1);
    if (error) return { status: 'unavailable', resources: [] };
    const rows = (data ?? []) as unknown as PublicResourceRow[];
    return {
      status: 'ok',
      resources: rows.map((r) => toResourceItem(r, SUBJECTS)).filter((r): r is ResourceItem => r !== null),
    };
  } catch {
    return { status: 'unavailable', resources: [] };
  }
}

export interface PublishedResourceResult {
  status: LibraryStatus;
  row: PublicResourceRow | null;
}

export async function getPublishedResource(id: string): Promise<PublishedResourceResult> {
  'use cache';
  cacheLife('minutes');
  cacheTag(LIBRARY_TAG);

  if (!isUuid(id)) return { status: 'ok', row: null };
  const client = createPublicSupabaseClient();
  if (!client) return { status: 'not-configured', row: null };

  try {
    const { data, error } = await client
      .from('resources')
      .select(PUBLIC_RESOURCE_COLUMNS)
      .eq('id', id)
      .eq('status', 'published')
      .maybeSingle();
    if (error) return { status: 'unavailable', row: null };
    return { status: 'ok', row: (data as unknown as PublicResourceRow | null) ?? null };
  } catch {
    return { status: 'unavailable', row: null };
  }
}

/** Public contributor credits: the names contributors chose to show, with how many of their resources are live. */
export async function getContributorCredits(): Promise<{ status: LibraryStatus; credits: Array<{ name: string; count: number }> }> {
  'use cache';
  cacheLife('minutes');
  cacheTag(LIBRARY_TAG);

  const library = await getPublishedLibrary();
  const counts = new Map<string, number>();
  for (const r of library.resources) {
    if (r.author === ANONYMOUS_CONTRIBUTOR) continue;
    counts.set(r.author, (counts.get(r.author) ?? 0) + 1);
  }
  const credits = [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { status: library.status, credits };
}
