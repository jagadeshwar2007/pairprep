import React from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { markNotificationReadAction } from '@/lib/actions/account';
import { formatDate } from '@/lib/workflow';
import type { NotificationRow } from '@/lib/supabase/types';
import { ActionButton } from '@/components/ui/ActionButton';
import { EmptyState } from '@/components/ui/Feedback';
import { cn } from '@/lib/utils';

/** Notifications are written only by the database workflow; this lists them and lets the owner mark them read. */
export function NotificationList({ rows, compact = false }: { rows: NotificationRow[]; compact?: boolean }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="No notifications"
        description="You will hear here when a reviewer comments on, asks for changes to, or publishes something you submitted."
        className={compact ? 'py-8' : undefined}
      />
    );
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {rows.map((n) => (
        <li key={n.id} className={cn('flex items-start gap-3 px-4 py-3.5 sm:px-5', !n.read_at && 'bg-indigo-50/40')}>
          <span
            className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-indigo-600')}
            aria-label={n.read_at ? undefined : 'Unread'}
            role={n.read_at ? undefined : 'img'}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{n.title}</p>
            {n.body && <p className="mt-0.5 text-sm text-ink-muted">{n.body}</p>}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
              <time dateTime={n.created_at}>{formatDate(n.created_at, true)}</time>
              {n.submission_id && (
                <Link href={`/my-submissions/${n.submission_id}`} className="font-medium text-indigo-700 hover:underline">
                  View submission
                </Link>
              )}
            </div>
          </div>
          {!n.read_at && !compact && (
            <ActionButton action={markNotificationReadAction.bind(null, n.id)} variant="ghost" size="sm">
              Mark read
            </ActionButton>
          )}
        </li>
      ))}
    </ul>
  );
}
