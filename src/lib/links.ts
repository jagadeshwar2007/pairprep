/**
 * Pure helpers for links that come from users: where to send someone after signing in, and how to show a shared
 * document link (Google Drive gets an embedded preview; anything else opens in a new tab).
 */

/**
 * Only same-site paths are allowed as a post-login destination. Anything else (absolute URLs, protocol-relative
 * `//host`, backslash tricks) falls back, so the login form cannot be used as an open redirect.
 */
export function safeNextPath(raw: string | null | undefined, fallback = '/dashboard'): string {
  const value = (raw ?? '').trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\') || value.includes('\\')) return fallback;
  if (/[\u0000-\u001f]/.test(value)) return fallback;
  try {
    // Resolving against a dummy origin must not change the origin.
    const url = new URL(value, 'https://pairprep.invalid');
    if (url.origin !== 'https://pairprep.invalid') return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export type DocumentLink =
  | { kind: 'drive-file'; id: string; previewUrl: string; openUrl: string; host: string }
  | { kind: 'drive-folder'; id: string; previewUrl: string; openUrl: string; host: string }
  | { kind: 'google-doc'; id: string; previewUrl: string; openUrl: string; host: string }
  | { kind: 'external'; openUrl: string; host: string }
  | { kind: 'invalid' };

const DRIVE_ID = /^[A-Za-z0-9_-]{10,}$/;

/** Classifies a stored https link. Never throws. */
export function parseDocumentLink(raw: string): DocumentLink {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { kind: 'invalid' };
  }
  if (url.protocol !== 'https:') return { kind: 'invalid' };
  const host = url.hostname.toLowerCase();
  const openUrl = url.toString();

  if (host === 'drive.google.com') {
    const file = url.pathname.match(/^\/file\/d\/([^/]+)/);
    // Older share links use /open?id=… or /uc?id=…; both name a file.
    const fileId = file?.[1] ?? (url.pathname === '/open' || url.pathname === '/uc' ? url.searchParams.get('id') : null);
    if (fileId && DRIVE_ID.test(fileId)) {
      return { kind: 'drive-file', id: fileId, previewUrl: `https://drive.google.com/file/d/${fileId}/preview`, openUrl, host };
    }
    const folder = url.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([^/]+)/);
    if (folder && DRIVE_ID.test(folder[1])) {
      return {
        kind: 'drive-folder',
        id: folder[1],
        previewUrl: `https://drive.google.com/embeddedfolderview?id=${folder[1]}#list`,
        openUrl,
        host,
      };
    }
    return { kind: 'external', openUrl, host };
  }

  if (host === 'docs.google.com') {
    const doc = url.pathname.match(/^\/(document|spreadsheets|presentation)\/d\/([^/]+)/);
    if (doc && DRIVE_ID.test(doc[2])) {
      return { kind: 'google-doc', id: doc[2], previewUrl: `https://docs.google.com/${doc[1]}/d/${doc[2]}/preview`, openUrl, host };
    }
  }

  return { kind: 'external', openUrl, host };
}

/** Button text for opening a stored link. */
export function openLinkLabel(link: DocumentLink): string {
  switch (link.kind) {
    case 'drive-file':
    case 'drive-folder':
      return 'Open in Google Drive';
    case 'google-doc':
      return 'Open in Google Docs';
    case 'external':
      return `Open on ${link.host.replace(/^www\./, '')}`;
    default:
      return 'Open link';
  }
}
