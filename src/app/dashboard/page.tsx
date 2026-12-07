import React, { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, ClipboardCheck, Plus, ShieldCheck, Wrench } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { NotificationList } from '@/components/account/NotificationList';
import { SubmissionList } from '@/components/workflow/SubmissionViews';
import { DashboardSkeleton } from '@/components/workflow/Skeletons';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { Page, Section } from '@/components/ui/Layout';
import { StatGrid } from '@/components/ui/Stats';
import { buttonClass } from '@/components/ui/Button';
import { accountLabel } from '@/lib/supabase/account';
import { listNotifications, listSubmissions } from '@/lib/data/submissions';
import { OPEN_STATUSES, countByStatus, friendlyDatabaseError } from '@/lib/workflow';

export const metadata = {
  title: 'Dashboard',
  robots: { index: false, follow: false },
};

const SHORTCUTS = [
  { href: '/resources', label: 'Browse the library', description: 'Notes and papers by branch, semester and subject.', icon: BookOpen },
  { href: '/submit', label: 'Contribute a resource', description: 'Share a link to your notes or papers.', icon: Plus },
  { href: '/tools', label: 'Study tools', description: 'Attendance, SGPA and CGPA calculators and more.', icon: Wrench },
];

async function Dashboard() {
  const gate = await gateAccount('/dashboard');
  if ('fallback' in gate) return gate.fallback;
  const { account } = gate;

  const [submissions, notifications] = await Promise.all([
    listSubmissions({ submitterId: account.id }),
    listNotifications(account.id, 5),
  ]);
  const counts = countByStatus(submissions.data);
  const inProgress = OPEN_STATUSES.reduce((n, s) => n + counts[s], 0);

  return (
    <>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-700">Dashboard</p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-ink sm:text-4xl">Hello, {accountLabel(account)}</h1>
          <p className="mt-2 text-sm text-ink-muted sm:text-base">Your contributions, their review status and what needs your attention.</p>
        </div>
        <Link href="/submit" className={buttonClass('primary')}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Contribute
        </Link>
      </header>

      {submissions.error ? (
        <Notice tone="error">{friendlyDatabaseError(submissions.error)}</Notice>
      ) : (
        <StatGrid
          items={[
            { label: 'Submitted', value: submissions.data.length, href: '/my-submissions' },
            { label: 'In review', value: inProgress, href: '/my-submissions?show=open' },
            { label: 'Needs changes', value: counts.changes_requested, href: '/my-submissions?show=changes' },
            { label: 'Published', value: counts.published, href: '/my-submissions?show=published' },
          ]}
        />
      )}

      {counts.changes_requested > 0 && (
        <Notice tone="warning" title="A reviewer asked for changes">
          Open{' '}
          <Link href="/my-submissions?show=changes" className="font-semibold underline">
            the submissions that need changes
          </Link>{' '}
          to read the feedback.
        </Notice>
      )}

      {(account.isReviewer || account.isAdmin) && (
        <div className="grid gap-4 md:grid-cols-2">
          {account.isReviewer && (
            <Link
              href="/reviewer"
              className="group flex items-center gap-4 rounded-card border border-indigo-200 bg-indigo-50/60 p-5 transition-colors hover:border-indigo-300"
            >
              <ClipboardCheck className="h-6 w-6 shrink-0 text-indigo-700" aria-hidden="true" />
              <span className="flex-1">
                <span className="block font-semibold text-ink">Reviewer workspace</span>
                <span className="block text-sm text-ink-muted">
                  You review {account.reviewerScopes.length === 1 ? '1 area' : `${account.reviewerScopes.length} areas`}.
                </span>
              </span>
              <ArrowRight className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            </Link>
          )}
          {account.isAdmin && (
            <Link
              href="/admin"
              className="group flex items-center gap-4 rounded-card border border-indigo-200 bg-indigo-50/60 p-5 transition-colors hover:border-indigo-300"
            >
              <ShieldCheck className="h-6 w-6 shrink-0 text-indigo-700" aria-hidden="true" />
              <span className="flex-1">
                <span className="block font-semibold text-ink">Admin console</span>
                <span className="block text-sm text-ink-muted">Approvals, reviewers, published resources and reports.</span>
              </span>
              <ArrowRight className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-[1.4fr_1fr]">
        <Section
          title="Recent submissions"
          action={
            <Link href="/my-submissions" className="text-sm font-medium text-indigo-700 hover:underline">
              View all
            </Link>
          }
        >
          {submissions.data.length > 0 ? (
            <SubmissionList rows={submissions.data.slice(0, 5)} hrefFor={(r) => `/my-submissions/${r.id}`} />
          ) : (
            <EmptyState
              icon={Plus}
              title="Nothing submitted yet"
              description="Share notes, papers or lab material and follow its review here."
              action={
                <Link href="/submit" className={buttonClass('primary')}>
                  Contribute a resource
                </Link>
              }
            />
          )}
        </Section>

        <Section
          title="Notifications"
          action={
            <Link href="/notifications" className="text-sm font-medium text-indigo-700 hover:underline">
              View all{account.unreadNotifications ? ` (${account.unreadNotifications} new)` : ''}
            </Link>
          }
        >
          <NotificationList rows={notifications.data} compact />
        </Section>
      </div>

      <Section title="Shortcuts">
        <ul className="grid gap-3 md:grid-cols-3">
          {SHORTCUTS.map(({ href, label, description, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="group flex h-full items-start gap-3 rounded-card border border-line bg-surface p-4 shadow-card transition-colors hover:border-indigo-300"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-indigo-50 text-indigo-700">
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{label}</span>
                  <span className="block text-xs text-ink-muted">{description}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

export default function DashboardPage() {
  return (
    <Page>
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </Page>
  );
}
