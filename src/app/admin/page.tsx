import React, { Suspense } from 'react';
import Link from 'next/link';
import { Inbox } from 'lucide-react';
import { BRANCHES, SUBJECTS } from '@/data/academicData';
import { gateAccount } from '@/components/account/gate';
import { SubmissionList } from '@/components/workflow/SubmissionViews';
import { DashboardSkeleton } from '@/components/workflow/Skeletons';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { Section } from '@/components/ui/Layout';
import { StatGrid } from '@/components/ui/Stats';
import { Table, TBody, TD, TH, THead } from '@/components/ui/Table';
import { listSubmissions } from '@/lib/data/submissions';
import { listAllResources, listPermissions, listProfiles, listReports, profileNamer } from '@/lib/data/admin';
import { countByStatus, friendlyDatabaseError } from '@/lib/workflow';

export const metadata = { title: 'Overview' };

const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

async function AdminOverview() {
  const gate = await gateAccount('/admin', 'admin');
  if ('fallback' in gate) return gate.fallback;

  const [submissions, resources, permissions, reports, profiles] = await Promise.all([
    listSubmissions({ limit: 1000 }),
    listAllResources(),
    listPermissions(),
    listReports('open'),
    listProfiles(),
  ]);
  const firstError = [submissions, resources, permissions, reports, profiles].find((r) => r.error)?.error;
  if (firstError) return <Notice tone="error">{friendlyDatabaseError(firstError)}</Notice>;

  const counts = countByStatus(submissions.data);
  const awaiting = submissions.data.filter((s) => s.status === 'recommended').reverse(); // oldest first
  const activeReviewers = new Set(permissions.data.filter((p) => !p.revoked_at).map((p) => p.reviewer_id)).size;
  const live = resources.data.filter((r) => r.status === 'published').length;
  const nameOf = profileNamer(profiles.data);

  return (
    <div className="space-y-8">
      <StatGrid
        items={[
          { label: 'Awaiting your approval', value: counts.recommended, href: '/admin/submissions?status=recommended' },
          { label: 'Waiting for review', value: counts.submitted + counts.in_review, href: '/admin/submissions?status=submitted' },
          { label: 'Published resources', value: live, href: '/admin/resources' },
          { label: 'Active reviewers', value: activeReviewers, href: '/admin/reviewers' },
          { label: 'Open reports', value: reports.data.length, href: '/admin/reports' },
        ]}
      />

      <Section
        title="Awaiting approval"
        description="A reviewer recommended these. Check them and publish or reject."
        action={
          <Link href="/admin/submissions?status=recommended" className="text-sm font-medium text-indigo-700 hover:underline">
            View all
          </Link>
        }
      >
        {awaiting.length > 0 ? (
          <SubmissionList
            rows={awaiting.slice(0, 5)}
            hrefFor={(r) => `/admin/submissions/${r.id}`}
            showSubmitter={(r) => `by ${nameOf(r.submitter_id)}`}
          />
        ) : (
          <EmptyState icon={Inbox} title="Nothing to approve" description="When a reviewer recommends a submission it appears here." />
        )}
      </Section>

      <CatalogHealth />
    </div>
  );
}

/** Computed from the catalog bundled with this build, so it cannot drift from what students see. */
function CatalogHealth() {
  const missingCodes = SUBJECTS.filter((s) => s.hasMissingCode).length;
  const flaggedCodes = SUBJECTS.filter((s) => s.isQuestionableCode).length;
  const branchRows = BRANCHES.map((b) => {
    const subjects = SUBJECTS.filter((s) => s.branchId === b.id);
    const present = new Set(subjects.map((s) => s.semester));
    return {
      b,
      total: subjects.length,
      noCode: subjects.filter((s) => s.hasMissingCode).length,
      missingSemesters: SEMESTERS.filter((n) => !present.has(n)),
    };
  });

  return (
    <Section title="Catalog health" description="Subjects in the catalog bundled with this build.">
      <StatGrid
        items={[
          { label: 'Subjects', value: SUBJECTS.length },
          { label: 'Branches', value: BRANCHES.length },
          { label: 'No course code', value: missingCodes },
          { label: 'Code flagged in source', value: flaggedCodes },
        ]}
      />
      <Table aria-label="Catalog coverage by branch">
        <THead>
          <tr>
            <TH>Branch</TH>
            <TH>Subjects</TH>
            <TH>Without code</TH>
            <TH>Semesters not listed</TH>
          </tr>
        </THead>
        <TBody>
          {branchRows.map(({ b, total, noCode, missingSemesters }) => (
            <tr key={b.id}>
              <TD className="font-medium text-ink">
                <span className="mr-2 font-mono text-xs text-indigo-700">{b.code}</span>
                {b.name}
              </TD>
              <TD>{total}</TD>
              <TD>{noCode}</TD>
              <TD>{missingSemesters.length ? missingSemesters.join(', ') : 'none'}</TD>
            </tr>
          ))}
        </TBody>
      </Table>
    </Section>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminOverview />
    </Suspense>
  );
}
