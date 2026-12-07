import React, { Suspense } from 'react';
import Link from 'next/link';
import { gateAccount } from '@/components/account/gate';
import { ImportTool } from '@/components/submit/ImportTool';
import { DetailSkeleton } from '@/components/workflow/Skeletons';
import { buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Feedback';
import { Page, PageHeader } from '@/components/ui/Layout';

export const metadata = {
  title: 'Import resources',
  description: 'Submit many Google Drive links for review at once from a CSV file.',
  robots: { index: false, follow: false },
};

async function ImportContent() {
  const gate = await gateAccount('/submit/import');
  if ('fallback' in gate) return gate.fallback;
  return <ImportTool />;
}

export default function ImportPage() {
  return (
    <Page>
      <PageHeader
        eyebrow="Contribute"
        title="Import resources from Google Drive"
        description="Turn a spreadsheet of Drive links into submissions. Each row becomes a normal submission under your account, and each one is reviewed and approved before it appears in the library."
        breadcrumbs={[{ label: 'Contribute', href: '/submit' }, { label: 'Import' }]}
        actions={
          <Link href="/submit" className={buttonClass('outline')}>
            Submit one resource
          </Link>
        }
      />
      <Notice title="Only import what you may share">
        Files stay where they are; PairPrep stores the link. If the files belong to someone else, such as a department mentoring group, get their
        permission before listing them, and put their name in the credit column. Each account can submit 10 resources per day.
      </Notice>
      <Suspense fallback={<DetailSkeleton />}>
        <ImportContent />
      </Suspense>
    </Page>
  );
}
