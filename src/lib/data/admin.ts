import 'server-only';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { PUBLIC_RESOURCE_COLUMNS } from '@/lib/supabase/resources';
import type { ProfileRow, PublicResourceRow, ReportRow, ReportStatus, ReviewerPermissionRow } from '@/lib/supabase/types';
import { shortId } from '@/lib/workflow';
import type { ReadResult } from './submissions';

/**
 * Administrator reads. They run as the signed-in user; RLS returns the full tables only when is_admin() is true, so a
 * non-administrator calling these just gets their own rows (or nothing).
 */

export async function listProfiles(): Promise<ReadResult<ProfileRow[]>> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, role, created_at, updated_at')
    .order('created_at', { ascending: true })
    .limit(1000);
  return { data: (data ?? []) as unknown as ProfileRow[], error: error?.message ?? null };
}

/** "Name (abcd1234)" for any profile id, falling back to the short id when there is no name. */
export function profileNamer(profiles: ProfileRow[]): (id: string | null | undefined) => string {
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return (id) => {
    if (!id) return 'Unknown';
    const p = byId.get(id);
    return p?.display_name ? `${p.display_name} (${shortId(id)})` : `Account ${shortId(id)}`;
  };
}

export async function listPermissions(): Promise<ReadResult<ReviewerPermissionRow[]>> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('reviewer_permissions')
    .select('id, reviewer_id, branch_id, subject_id, granted_by, granted_at, revoked_by, revoked_at')
    .order('granted_at', { ascending: false })
    .limit(1000);
  return { data: (data ?? []) as unknown as ReviewerPermissionRow[], error: error?.message ?? null };
}

/** Published and taken-down resources (administrators may read both). */
export async function listAllResources(): Promise<ReadResult<PublicResourceRow[]>> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('resources')
    .select(PUBLIC_RESOURCE_COLUMNS)
    .order('published_at', { ascending: false })
    .limit(1000);
  return { data: (data ?? []) as unknown as PublicResourceRow[], error: error?.message ?? null };
}

export async function listReports(status?: ReportStatus): Promise<ReadResult<ReportRow[]>> {
  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from('reports')
    .select('id, resource_id, reporter_id, reason, details, status, resolution_note, handled_by, handled_at, created_at')
    .order('created_at', { ascending: status === 'open' })
    .limit(500);
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  return { data: (data ?? []) as unknown as ReportRow[], error: error?.message ?? null };
}
