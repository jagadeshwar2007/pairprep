import React, { Suspense } from 'react';
import { gateAccount } from '@/components/account/gate';
import { NotificationList } from '@/components/account/NotificationList';
import { ListSkeleton } from '@/components/workflow/Skeletons';
import { ActionButton } from '@/components/ui/ActionButton';
import { Notice } from '@/components/ui/Feedback';
import { Page, PageHeader } from '@/components/ui/Layout';
import { listNotifications } from '@/lib/data/submissions';
import { markAllNotificationsReadAction } from '@/lib/actions/account';
import { friendlyDatabaseError } from '@/lib/workflow';

export const metadata = {
  title: 'Notifications',
  robots: { index: false, follow: false },
};

async function Notifications() {
  const gate = await gateAccount('/notifications');
  if ('fallback' in gate) return gate.fallback;

  const { data, error } = await listNotifications(gate.account.id, 100);
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;
  const unread = data.filter((n) => !n.read_at).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{unread === 0 ? 'You are all caught up.' : `${unread} unread`}</p>
        {unread > 0 && (
          <ActionButton action={markAllNotificationsReadAction} variant="outline" size="sm">
            Mark all as read
          </ActionButton>
        )}
      </div>
      <NotificationList rows={data} />
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <Page>
      <PageHeader
        eyebrow="Your account"
        title="Notifications"
        description="Updates about your submissions and your reviewer access. The latest 100 are shown."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Notifications' }]}
      />
      <Suspense fallback={<ListSkeleton />}>
        <Notifications />
      </Suspense>
    </Page>
  );
}
