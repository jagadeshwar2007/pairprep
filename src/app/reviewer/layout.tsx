import React from 'react';
import { Page, PageHeader } from '@/components/ui/Layout';
import { SectionNav } from '@/components/ui/SectionNav';

export const metadata = {
  title: { default: 'Reviewer workspace', template: '%s | Reviewer | PairPrep' },
  robots: { index: false, follow: false },
};

const TABS = [
  { href: '/reviewer', label: 'Overview' },
  { href: '/reviewer/queue', label: 'Review queue' },
  { href: '/reviewer/assigned', label: 'My open reviews' },
  { href: '/reviewer/activity', label: 'Activity' },
];

/** Static chrome only. Each page checks the account itself, behind its own Suspense boundary. */
export default function ReviewerLayout({ children }: { children: React.ReactNode }) {
  return (
    <Page className="!space-y-6">
      <PageHeader
        eyebrow="Reviewer workspace"
        title="Review submissions"
        description="Check submissions in the branches and subjects you are authorised for. Reviews recommend; an administrator gives final approval."
      />
      <SectionNav label="Reviewer workspace" items={TABS} />
      {children}
    </Page>
  );
}
