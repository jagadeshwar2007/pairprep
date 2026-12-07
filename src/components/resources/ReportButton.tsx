'use client';

import React, { useState } from 'react';
import { Flag } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ReportResourceModal } from './ReportResourceModal';

export function ReportButton({ resourceId, title }: { resourceId: string; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <Flag className="h-3.5 w-3.5" aria-hidden="true" /> Report a problem
      </Button>
      <ReportResourceModal resource={{ id: resourceId, title, isDemo: false }} isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}
