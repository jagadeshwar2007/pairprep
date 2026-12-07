import React, { Suspense } from 'react';
import Link from 'next/link';
import { HeartHandshake } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { buttonClass } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/Feedback';
import { Page, PageHeader, Section } from '@/components/ui/Layout';
import { CheckList, ProcessList } from '@/components/ui/Navigation';
import { LibraryStatusNotice } from '@/components/resources/LibraryStatusNotice';
import { getContributorCredits } from '@/lib/data/library';

export const metadata = {
  title: 'Community',
  description: 'Contribute study resources, become a reviewer, and see who has shared material on PairPrep.',
};

/** Names contributors chose to be credited with on published resources. Anonymous contributions are not listed. */
async function Contributors() {
  const { status, credits } = await getContributorCredits();
  if (status !== 'ok') return <LibraryStatusNotice status={status} />;
  if (credits.length === 0) {
    return (
      <EmptyState
        icon={HeartHandshake}
        title="No credited contributors yet"
        description="When a contribution is published with a credit name, it is listed here."
        action={
          <Link href="/submit" className={buttonClass('primary')}>
            Be the first
          </Link>
        }
      />
    );
  }
  return (
    <ul className="flex flex-wrap gap-2">
      {credits.map((c) => (
        <li key={c.name} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-ink shadow-card">
          {c.name}
          <span className="text-xs tabular-nums text-ink-muted">
            {c.count} {c.count === 1 ? 'resource' : 'resources'}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function CommunityPage() {
  return (
    <Page>
      <PageHeader
        eyebrow="Community"
        title="Built by students, for the next batch"
        description="PairPrep grows when students share what helped them. Here is how to contribute, how review works, and who has contributed."
        breadcrumbs={[{ label: 'Community' }]}
        actions={
          <Link href="/submit" className={buttonClass('primary')}>
            Contribute a resource
          </Link>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold text-ink">A good contribution</h2>
          <div className="mt-4">
            <CheckList
              items={[
                'Is your own work, or something you may share',
                'Is readable and complete',
                'Names the session or syllabus it follows',
                'Is attached to the right subject',
                'Is shared with “Anyone with the link can view”',
              ]}
            />
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold text-ink">After you submit</h2>
          <div className="mt-4">
            <ProcessList
              steps={[
                { title: 'Review', description: 'A reviewer for that branch or subject checks it and may ask you for changes.' },
                { title: 'Changes, if asked', description: 'You get a notification. Edit the submission and send it back.' },
                { title: 'Approval', description: 'An administrator approves it and it is published, with your credit name if you gave one.' },
              ]}
            />
          </div>
        </Card>
      </div>

      <Section title="Becoming a reviewer" description="Reviewers check contributions for the branches or subjects they know well.">
        <Card className="p-5 text-sm leading-relaxed text-ink-muted sm:p-6">
          <p>
            Reviewer access is given by a PairPrep administrator, for one branch or one subject at a time. If an administrator has asked you to review,
            send them the account ID from your{' '}
            <Link href="/account" className="font-medium text-indigo-700 hover:underline">
              account settings
            </Link>
            . You will get a notification when access is granted, and a Reviewer workspace link appears in your account menu.
          </p>
          <p className="mt-3">Reviewers never review their own submissions, and a review only recommends: an administrator makes the final call.</p>
        </Card>
      </Section>

      <Section title="Contributors" description="Credited contributors to published resources.">
        <Suspense fallback={<Skeleton className="h-10 w-full" />}>
          <Contributors />
        </Suspense>
      </Section>
    </Page>
  );
}
