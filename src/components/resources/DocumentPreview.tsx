import React from 'react';
import { ExternalLink, Link2 } from 'lucide-react';
import { openLinkLabel, parseDocumentLink } from '@/lib/links';
import { buttonClass } from '@/components/ui/Button';

/**
 * Shows a shared document. Google Drive and Docs links get an embedded preview (Google renders it, and only if the
 * file is shared publicly); everything else gets a clear "opens on another site" button. Nothing is downloaded or
 * proxied through PairPrep.
 */
export function DocumentPreview({ url, title }: { url: string; title: string }) {
  const link = parseDocumentLink(url);
  if (link.kind === 'invalid') {
    return <p className="text-sm text-ink-muted">This resource does not have a valid link.</p>;
  }

  const open = (
    <a href={link.openUrl} target="_blank" rel="noopener noreferrer nofollow" className={buttonClass('primary', 'md')}>
      <ExternalLink className="h-4 w-4" aria-hidden="true" />
      {openLinkLabel(link)}
    </a>
  );

  if (link.kind === 'external') {
    return (
      <div className="flex flex-col items-start gap-3 rounded-card border border-line bg-surface-muted/60 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-medium text-ink">Hosted on {link.host.replace(/^www\./, '')}</p>
            <p className="mt-0.5 text-ink-muted">A preview is not available for this site. The link opens in a new tab.</p>
          </div>
        </div>
        {open}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-card border border-line bg-surface-muted shadow-card">
        <iframe
          src={link.previewUrl}
          title={`Preview of ${title}`}
          className="block h-[60vh] min-h-[22rem] w-full"
          loading="lazy"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          allow="fullscreen"
        />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-ink-muted">
          If the preview is blank, the owner may not have shared the file publicly. Opening it in Google may ask you to sign in.
        </p>
        {open}
      </div>
    </div>
  );
}
