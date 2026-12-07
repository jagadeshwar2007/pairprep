'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { Modal } from '@/components/ui/Modal';
import { Button, buttonClass } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Field } from '@/components/ui/Controls';
import { Notice } from '@/components/ui/Feedback';
import { Textarea } from '@/components/ui/Input';
import { reportResourceAction } from '@/lib/actions/account';
import { REPORT_REASONS } from '@/lib/workflow';
import type { ReportReason } from '@/lib/supabase/types';
import { ResourceItem } from '@/types';

interface ReportResourceModalProps {
  resource: Pick<ResourceItem, 'id' | 'title' | 'isDemo'> | null;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Sends a report about a published resource to the administrators (the `reports` table). Signing in is required so
 * one person cannot flood the queue; the database also allows only one open report per person per resource.
 */
export function ReportResourceModal({ resource, isOpen, onClose }: ReportResourceModalProps) {
  const [reason, setReason] = useState<ReportReason>('broken_link');
  const [details, setDetails] = useState('');
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  if (!resource) return null;

  const close = () => {
    setResult(null);
    setDetails('');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await reportResourceAction(resource.id, reason, details);
        setResult({ ok: res.status === 'success', message: res.status === 'idle' ? '' : res.message });
      } catch {
        setResult({ ok: false, message: 'Could not send the report. Try again.' });
      }
    });
  };

  const signInNeeded = result && !result.ok && /sign in/i.test(result.message);

  return (
    <Modal isOpen={isOpen} onClose={close} title="Report a problem" description={`Resource: ${resource.title}`} maxWidth="md">
      {resource.isDemo ? (
        <div className="space-y-4">
          <Notice tone="demo">This is a demonstration entry, so there is nothing to report.</Notice>
          <Button variant="primary" onClick={close} className="w-full">
            Close
          </Button>
        </div>
      ) : result?.ok ? (
        <div className="space-y-4">
          <Notice tone="success" live>
            {result.message}
          </Notice>
          <Button variant="primary" onClick={close} className="w-full">
            Close
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {result && !result.ok && (
            <Notice tone="error" live>
              {result.message}
              {signInNeeded && (
                <span className="mt-2 block">
                  <Link href={`/login?next=/resource/${resource.id}`} className={buttonClass('outline', 'sm')}>
                    Sign in
                  </Link>
                </span>
              )}
            </Notice>
          )}

          <Field label="Reason" htmlFor="report-reason">
            <Select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
              {(Object.keys(REPORT_REASONS) as ReportReason[]).map((r) => (
                <option key={r} value={r}>
                  {REPORT_REASONS[r]}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Details (optional)" htmlFor="report-details">
            <Textarea
              id="report-details"
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="What is wrong with this resource?"
            />
          </Field>

          <p className="text-xs text-ink-muted">Reports go to the PairPrep administrators. You need to be signed in.</p>

          <div className="flex gap-2 pt-1">
            <Button type="submit" variant="primary" className="flex-1" isLoading={pending}>
              Send report
            </Button>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
