import React, { Suspense } from 'react';
import Link from 'next/link';
import { LogIn } from 'lucide-react';
import { SubmissionForm } from '@/components/submit/SubmissionForm';
import { DatabaseNotReady, NotConfigured } from '@/components/account/gate';
import { EmptyState, Skeleton } from '@/components/ui/Feedback';
import { CheckList, ProcessList } from '@/components/ui/Navigation';
import { Card } from '@/components/ui/Card';
import { buttonClass } from '@/components/ui/Button';
import { Page, PageHeader } from '@/components/ui/Layout';
import { getAccountState } from '@/lib/supabase/account';

export const metadata = {
  title: 'Contribute a resource',
  description: 'Share notes, papers and lab material with other MNNIT students. Every contribution is reviewed before it is published.',
};

async function SubmitContent() {
  const state = await getAccountState();
  if (state.kind === 'not-configured') return <NotConfigured />;
  if (state.kind === 'signed-out') {
    return (
      <EmptyState
        icon={LogIn}
        title="Sign in to contribute"
        description="Contributions are tied to an account so you can follow their review and fix anything a reviewer asks for. Your name is only shown if you choose to be credited."
        action={
          <>
            <Link href="/login?next=/submit" className={buttonClass('primary')}>
              Sign in
            </Link>
            <Link href="/register" className={buttonClass('outline')}>
              Create an account
            </Link>
          </>
        }
      />
    );
  }
  if (!state.account.databaseReady) return <DatabaseNotReady />;
  return <SubmissionForm />;
}

function FormSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading the form">
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-4 rounded-card border border-line bg-surface p-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

export default function SubmitResourcePage() {
  return (
    <Page>
      <PageHeader
        eyebrow="Contribute"
        title="Share a resource"
        description="Notes, papers and lab material help the next batch. Add a link to your document and tell us where it belongs."
        breadcrumbs={[{ label: 'Contribute' }]}
        actions={
          <>
            <Link href="/submit/import" className={buttonClass('ghost')}>
              Import many from a CSV
            </Link>
            <Link href="/my-submissions" className={buttonClass('outline')}>
              My submissions
            </Link>
          </>
        }
      />

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_20rem]">
        <Suspense fallback={<FormSkeleton />}>
          <SubmitContent />
        </Suspense>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card className="p-5">
            <h2 className="mb-4 text-sm font-semibold text-ink">How review works</h2>
            <ProcessList
              steps={[
                { title: 'You submit', description: 'It is saved as pending and is not visible to other students.' },
                {
                  title: 'A reviewer checks it',
                  description: 'Reviewers are authorised by an administrator for specific branches or subjects. They can ask you for changes.',
                },
                { title: 'An administrator approves', description: 'Nothing is published without final administrator approval.' },
                { title: 'It goes into the library', description: 'Published resources are marked as reviewed, so students know what to trust.' },
              ]}
            />
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-ink">A good submission</h2>
            <CheckList
              items={[
                'Is your own work, or something you may share',
                'Is readable and complete',
                'Names the session or syllabus it follows',
                'Is attached to the right subject',
              ]}
            />
          </Card>
        </aside>
      </div>
    </Page>
  );
}
