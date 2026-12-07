import React from 'react';
import { Notice } from '@/components/ui/Feedback';
import type { LibraryStatus } from '@/lib/data/libraryStatus';

/** Says why the library might look empty, instead of pretending nothing was published. Renders nothing when fine. */
export function LibraryStatusNotice({ status }: { status: LibraryStatus }) {
  if (status === 'ok') return null;
  if (status === 'not-configured') {
    return (
      <Notice title="The library is not connected">
        This copy of PairPrep is not connected to its database, so published resources cannot be shown. Subjects and study tools still work.
      </Notice>
    );
  }
  return (
    <Notice tone="warning" title="Published resources could not be loaded">
      The library database did not respond, or has not been set up yet. Subjects and study tools still work. Try again in a few minutes.
    </Notice>
  );
}
