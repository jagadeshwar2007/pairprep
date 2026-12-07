'use server';

import { refresh } from 'next/cache';
import { getSessionUser } from '@/lib/supabase/auth';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { validateDisplayName } from '@/lib/authValidation';
import { isUuid } from '@/lib/ids';
import { friendlyDatabaseError, isReportReason } from '@/lib/workflow';
import { done, fail, field, type ActionState } from './state';

export async function updateDisplayNameAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return fail('Your session has ended. Sign in again.');
  const name = field(formData, 'displayName').trim();
  const error = validateDisplayName(name);
  if (error) return fail(error, { displayName: error }, { displayName: name });

  const supabase = await createServerSupabaseClient();
  // The column grant allows display_name only; RLS limits the row to the caller's own profile.
  const { error: dbError } = await supabase.from('profiles').update({ display_name: name }).eq('id', user.id);
  if (dbError) return fail(friendlyDatabaseError(dbError.message), undefined, { displayName: name });
  refresh();
  return done('Your name has been updated.');
}

export async function markNotificationReadAction(id: string): Promise<ActionState> {
  if (!isUuid(id)) return fail('Notification not found.');
  const user = await getSessionUser();
  if (!user) return fail('Your session has ended. Sign in again.');
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).is('read_at', null);
  if (error) return fail(friendlyDatabaseError(error.message));
  refresh();
  return done('Marked as read.');
}

export async function markAllNotificationsReadAction(): Promise<ActionState> {
  const user = await getSessionUser();
  if (!user) return fail('Your session has ended. Sign in again.');
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .is('read_at', null);
  if (error) return fail(friendlyDatabaseError(error.message));
  refresh();
  return done('All notifications marked as read.');
}

export async function reportResourceAction(resourceId: string, reason: string, details: string): Promise<ActionState> {
  if (!isUuid(resourceId)) return fail('Resource not found.');
  if (!isReportReason(reason)) return fail('Choose a reason.');
  const text = details.trim();
  if (text.length > 1000) return fail('Keep the details under 1000 characters.');
  const user = await getSessionUser();
  if (!user) return fail('Sign in to report a problem, so a moderator can follow up.');

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from('reports').insert({ resource_id: resourceId, reporter_id: user.id, reason, details: text });
  if (error) {
    if (/duplicate key|reports_one_open_per_user/i.test(error.message)) return fail('You already have an open report for this resource.');
    return fail(friendlyDatabaseError(error.message));
  }
  return done('Thanks. Your report was sent to the administrators.');
}
