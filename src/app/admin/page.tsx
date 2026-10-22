import React from 'react';
import { BRANCHES, SUBJECTS } from '@/data/academicData';
import { DEMO_RESOURCES } from '@/data/resourcesData';
import { DEMO_PRACTICE_QUESTIONS } from '@/data/practiceQuestionsData';
import { Card } from '@/components/ui/Card';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { Page, PageHeader, Section } from '@/components/ui/Layout';
import { ProcessList } from '@/components/ui/Navigation';
import { Table, TBody, TD, TH, THead } from '@/components/ui/Table';
import { Inbox } from 'lucide-react';

export const metadata = {
  title: 'Review workspace',
  description: 'How moderation and publication of PairPrep resources is planned to work. Not available yet.',
  robots: { index: false, follow: false },
};

const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

const ROLES = [
  {
    name: 'Student contributor',
    can: 'Submits a resource and sees its review comments and status.',
    cannot: 'Cannot see other students’ pending submissions or publish anything.',
  },
  {
    name: 'Reviewer',
    can: 'Reads submissions assigned to them, checks them against the syllabus and leaves review comments.',
    cannot:
      'Is authorised by an administrator by hand, and only for specific branches or subjects. Cannot publish, and cannot review outside that scope.',
  },
  {
    name: 'Administrator',
    can: 'Authorises reviewers, sets their scope and gives the final approval for every publication.',
    cannot: 'Nothing reaches students without this approval.',
  },
];

export default function ReviewWorkspacePage() {
  // Everything below is computed from the real data files, so it cannot drift from the app.
  const missingCodes = SUBJECTS.filter((s) => s.hasMissingCode).length;
  const flaggedCodes = SUBJECTS.filter((s) => s.isQuestionableCode).length;
  const demoResources = DEMO_RESOURCES.filter((r) => r.isDemo).length;
  const realResources = DEMO_RESOURCES.length - demoResources;
  const unresolved =
    DEMO_RESOURCES.filter((r) => r.subjectMapping?.status === 'unresolved').length +
    DEMO_PRACTICE_QUESTIONS.filter((q) => q.subjectMapping?.status === 'unresolved').length;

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
    <Page>
      <PageHeader
        eyebrow="Review workspace"
        title="Moderation and review"
        description="Reviewing and publishing resources is not connected to a backend yet. This page explains the planned model and shows the state of the catalog."
        breadcrumbs={[{ label: 'Review workspace' }]}
      />

      <Notice tone="warning" title="Nothing on this page can approve, reject or publish">
        There is no sign-in, no permission system and no submission storage yet, so this page has no actions. It also has no access control, which is
        why it shows only information that is already public. Real authentication and server-side role checks must exist before any review action is
        added.
      </Notice>

      <Section title="Planned review model" description="How roles and permissions are intended to work. None of this is active.">
        <div className="grid gap-4 md:grid-cols-3">
          {ROLES.map((r) => (
            <Card key={r.name} className="space-y-3 p-5">
              <h3 className="text-sm font-semibold text-ink">{r.name}</h3>
              <p className="text-sm text-ink-muted">{r.can}</p>
              <p className="border-t border-line pt-3 text-sm text-ink-muted">{r.cannot}</p>
            </Card>
          ))}
        </div>

        <Card className="p-5 sm:p-6">
          <h3 className="mb-4 text-sm font-semibold text-ink">Publication path</h3>
          <ProcessList
            steps={[
              { title: 'Submission', description: 'A student submits a resource. It stays private and pending.' },
              { title: 'Scoped review', description: 'A reviewer authorised for that branch or subject checks it and records comments.' },
              { title: 'Administrator approval', description: 'An administrator reviews the outcome and must approve before anything is published.' },
              { title: 'Publication with status', description: 'The resource appears with its true verification status. Anything not approved stays hidden.' },
            ]}
          />
        </Card>
      </Section>

      <Section title="Review queue">
        <EmptyState
          icon={Inbox}
          title="Nothing to review"
          description="Submissions are not collected yet, so there is no queue. When the backend exists, only authorised reviewers and administrators will see pending items here."
        />
      </Section>

      <Section title="Catalog health" description="Computed live from the subject data and demo resources in this build.">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-5">
          {[
            ['Subjects', String(SUBJECTS.length)],
            ['No course code', String(missingCodes)],
            ['Code flagged in source', String(flaggedCodes)],
            ['Demo resources', String(demoResources)],
            ['Real resources', String(realResources)],
          ].map(([k, v]) => (
            <div key={k} className="bg-surface px-4 py-3">
              <dt className="text-xs text-ink-muted">{k}</dt>
              <dd className="mt-0.5 text-xl font-semibold text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        {unresolved > 0 && (
          <Notice title="Undecided subject matches">
            {unresolved} demo links (resources and practice questions) are attached to a subject record whose identity is still undecided.
          </Notice>
        )}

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
    </Page>
  );
}
