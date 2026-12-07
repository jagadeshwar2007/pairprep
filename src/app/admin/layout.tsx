import React from 'react';
import { Page, PageHeader } from '@/components/ui/Layout';
import { SectionNav } from '@/components/ui/SectionNav';

export const metadata = {
  title: { default: 'Admin console', template: '%s | Admin | PairPrep' },
  robots: { index: false, follow: false },
};

const TABS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/submissions', label: 'Submissions' },
  { href: '/admin/reviewers', label: 'Reviewers' },
  { href: '/admin/resources', label: 'Published resources' },
  { href: '/admin/reports', label: 'Reports' },
];

/** Static chrome only. Each page checks for an administrator itself, behind its own Suspense boundary. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Page className="!space-y-6">
      <PageHeader
        eyebrow="Admin console"
        title="Moderation and publication"
        description="Approve what reviewers recommend, manage who can review, and look after the published library."
      />
      <SectionNav label="Admin console" items={TABS} />
      {children}
    </Page>
  );
}
