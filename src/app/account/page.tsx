import React, { Suspense } from 'react';
import { LogOut } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { CopyButton, DisplayNameForm } from '@/components/account/AccountForms';
import { NewPasswordForm } from '@/components/auth/AuthForms';
import { DetailSkeleton } from '@/components/workflow/Skeletons';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Page, PageHeader } from '@/components/ui/Layout';
import { signOutAction } from '@/lib/actions/auth';
import { findBranch, findSubject, subjectTitle } from '@/lib/catalog';
import { formatDate } from '@/lib/workflow';

export const metadata = {
  title: 'Account settings',
  robots: { index: false, follow: false },
};

function SettingsSection({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Card className="grid gap-6 p-5 sm:p-6 md:grid-cols-[14rem_1fr]">
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
        <p className="mt-1 text-sm text-ink-muted">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </Card>
  );
}

async function AccountSettings() {
  const gate = await gateAccount('/account');
  if ('fallback' in gate) return gate.fallback;
  const { account } = gate;

  return (
    <div className="space-y-6">
      <SettingsSection title="Profile" description="How PairPrep addresses you.">
        <DisplayNameForm current={account.displayName ?? ''} />
      </SettingsSection>

      <SettingsSection title="Account" description="Your sign-in email and roles.">
        <dl className="space-y-4 text-sm">
          <div>
            <dt className="text-xs text-ink-muted">Email</dt>
            <dd className="mt-0.5 font-medium text-ink">{account.email ?? 'Not available'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Account ID</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2">
              <code className="break-all rounded bg-surface-muted px-2 py-1 font-mono text-xs text-ink">{account.id}</code>
              <CopyButton value={account.id} label="Copy account ID" />
            </dd>
            <dd className="mt-1 text-xs text-ink-muted">An administrator needs this ID to give you reviewer access.</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Roles</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              <Badge variant="neutral">Contributor</Badge>
              {account.isReviewer && <Badge variant="primary">Reviewer</Badge>}
              {account.isAdmin && <Badge variant="primary">Administrator</Badge>}
            </dd>
          </div>
          {account.isReviewer && (
            <div>
              <dt className="text-xs text-ink-muted">You review</dt>
              <dd className="mt-1">
                <ul className="space-y-1">
                  {account.reviewerScopes.map((scope) => {
                    const subject = findSubject(scope.subject_id);
                    const branch = findBranch(scope.branch_id);
                    return (
                      <li key={scope.id} className="text-ink">
                        {subject ? subjectTitle(subject) : branch ? `All of ${branch.name}` : 'Unknown area'}
                        <span className="text-ink-muted"> · since {formatDate(scope.granted_at)}</span>
                      </li>
                    );
                  })}
                </ul>
              </dd>
            </div>
          )}
        </dl>
      </SettingsSection>

      <SettingsSection title="Password" description="Use a password you do not use on any other site.">
        <NewPasswordForm submitLabel="Change password" />
      </SettingsSection>

      <SettingsSection title="Sign out" description="Sign out of PairPrep on this device.">
        <form action={signOutAction}>
          <Button type="submit" variant="outline">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </Button>
        </form>
      </SettingsSection>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Page>
      <PageHeader
        eyebrow="Your account"
        title="Account settings"
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Account settings' }]}
      />
      <Suspense fallback={<DetailSkeleton />}>
        <AccountSettings />
      </Suspense>
    </Page>
  );
}
