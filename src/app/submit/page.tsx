import React from 'react';
import { SubmissionForm } from '@/components/submit/SubmissionForm';
import { Notice } from '@/components/ui/Feedback';
import { CheckList, ProcessList } from '@/components/ui/Navigation';
import { Card } from '@/components/ui/Card';
import { Page, PageHeader } from '@/components/ui/Layout';

export const metadata = {
  title: 'Contribute a resource',
  description: 'Preview how contributing a resource to PairPrep will work. Submissions are not available yet.',
};

export default function SubmitResourcePage() {
  return (
    <Page>
      <PageHeader
        eyebrow="Contribute"
        title="Share a resource"
        description="Notes, papers and lab material help the next batch. This is a preview of the form; submissions are not open yet."
        breadcrumbs={[{ label: 'Contribute' }]}
      />

      <Notice tone="warning" title="Submissions are not available yet">
        You can fill in and check the form, but nothing is uploaded, stored or reviewed. There is no review queue behind it.
      </Notice>

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_20rem]">
        <SubmissionForm />

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">How review will work</h2>
              <span className="rounded-md border border-line bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink-muted">Planned</span>
            </div>
            <ProcessList
              steps={[
                { title: 'You submit', description: 'Your entry is saved as pending. It is not visible to other students.' },
                {
                  title: 'A reviewer checks it',
                  description: 'Reviewers are authorised by hand and only for the branches or subjects they are assigned. They can leave comments for you.',
                },
                { title: 'An administrator approves', description: 'Nothing is published without final administrator approval.' },
                { title: 'It is published with a status', description: 'The resource shows whether it has been verified, so you know what to trust.' },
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
