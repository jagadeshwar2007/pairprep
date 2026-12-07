import React, { Suspense } from 'react';
import { Users } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { GrantReviewerForm } from '@/components/admin/AdminForms';
import { ListSkeleton } from '@/components/workflow/Skeletons';
import { ActionButton } from '@/components/ui/ActionButton';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { Section } from '@/components/ui/Layout';
import { Table, TBody, TD, TH, THead } from '@/components/ui/Table';
import { listPermissions, listProfiles, profileNamer } from '@/lib/data/admin';
import { revokeReviewerAction } from '@/lib/actions/admin';
import { findBranch, findSubject, subjectTitle } from '@/lib/catalog';
import { formatDate, friendlyDatabaseError } from '@/lib/workflow';
import type { ReviewerPermissionRow } from '@/lib/supabase/types';

export const metadata = { title: 'Reviewers' };

function scopeLabel(p: ReviewerPermissionRow): string {
  const subject = findSubject(p.subject_id);
  if (subject) return subjectTitle(subject);
  const branch = findBranch(p.branch_id);
  return branch ? `${branch.code}: all subjects` : 'Unknown area';
}

async function Reviewers() {
  const gate = await gateAccount('/admin/reviewers', 'admin');
  if ('fallback' in gate) return gate.fallback;

  const [permissions, profiles] = await Promise.all([listPermissions(), listProfiles()]);
  const error = permissions.error ?? profiles.error;
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;

  const nameOf = profileNamer(profiles.data);
  const active = permissions.data.filter((p) => !p.revoked_at);
  const revoked = permissions.data.filter((p) => p.revoked_at);
  // You cannot grant yourself access (the database refuses it), so you are not offered.
  const people = profiles.data.filter((p) => p.id !== gate.account.id).map((p) => ({ id: p.id, label: nameOf(p.id) }));

  return (
    <div className="space-y-8">
      <Section title="Grant reviewer access" description="Reviewers can read and review submissions for one branch or one subject. They cannot publish.">
        <Card className="p-5 sm:p-6">
          <GrantReviewerForm people={people} />
        </Card>
      </Section>

      <Section title="Active reviewers" description={`${active.length} active grant${active.length === 1 ? '' : 's'}.`}>
        {active.length > 0 ? (
          <Table aria-label="Active reviewer grants">
            <THead>
              <tr>
                <TH>Reviewer</TH>
                <TH>Reviews</TH>
                <TH>Granted</TH>
                <TH>
                  <span className="sr-only">Actions</span>
                </TH>
              </tr>
            </THead>
            <TBody>
              {active.map((p) => (
                <tr key={p.id}>
                  <TD className="font-medium text-ink">{nameOf(p.reviewer_id)}</TD>
                  <TD>
                    <span className="mr-2">{scopeLabel(p)}</span>
                    <Badge variant="neutral" size="sm">
                      {p.subject_id ? 'Subject' : 'Branch'}
                    </Badge>
                  </TD>
                  <TD className="whitespace-nowrap">
                    {formatDate(p.granted_at)}
                    <span className="block text-xs text-ink-muted">by {nameOf(p.granted_by)}</span>
                  </TD>
                  <TD className="text-right">
                    <ActionButton
                      action={revokeReviewerAction.bind(null, p.id)}
                      variant="outline"
                      size="sm"
                      confirmText={`Revoke ${nameOf(p.reviewer_id)}'s access to ${scopeLabel(p)}?`}
                    >
                      Revoke
                    </ActionButton>
                  </TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : (
          <EmptyState icon={Users} title="No reviewers yet" description="Grant someone access above. Submissions wait in the queue until a reviewer covers their branch or subject." />
        )}
      </Section>

      {revoked.length > 0 && (
        <Section title="Revoked" description="Kept as a record of who could review what, and when.">
          <Table aria-label="Revoked reviewer grants">
            <THead>
              <tr>
                <TH>Reviewer</TH>
                <TH>Reviewed</TH>
                <TH>Revoked</TH>
              </tr>
            </THead>
            <TBody>
              {revoked.map((p) => (
                <tr key={p.id}>
                  <TD>{nameOf(p.reviewer_id)}</TD>
                  <TD>{scopeLabel(p)}</TD>
                  <TD className="whitespace-nowrap">
                    {formatDate(p.revoked_at)}
                    <span className="block text-xs text-ink-muted">by {nameOf(p.revoked_by)}</span>
                  </TD>
                </tr>
              ))}
            </TBody>
          </Table>
        </Section>
      )}
    </div>
  );
}

export default function AdminReviewersPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Reviewers />
    </Suspense>
  );
}
