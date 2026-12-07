import { describe, expect, it } from 'vitest';
import { openLinkLabel, parseDocumentLink, safeNextPath } from '@/lib/links';
import { isSignedInPath } from '@/lib/supabase/session';
import { validateDisplayName, validateEmail, validateNewPassword } from '@/lib/authValidation';
import { isUuid } from '@/lib/ids';
import { toResourceItem } from '@/lib/supabase/resources';
import { SUBJECTS } from '@/data/academicData';

describe('safeNextPath', () => {
  it('keeps same-site paths with their query', () => {
    expect(safeNextPath('/my-submissions?show=open')).toBe('/my-submissions?show=open');
    expect(safeNextPath('/resource/abc#top')).toBe('/resource/abc#top');
  });

  it('refuses anything that could leave the site', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', '\\\\evil', 'javascript:alert(1)', '', null, undefined]) {
      expect(safeNextPath(bad as string)).toBe('/dashboard');
    }
  });
});

describe('parseDocumentLink', () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUv';

  it('recognises Drive file links in their common shapes', () => {
    for (const url of [
      `https://drive.google.com/file/d/${id}/view?usp=sharing`,
      `https://drive.google.com/open?id=${id}`,
      `https://drive.google.com/uc?id=${id}&export=download`,
    ]) {
      const link = parseDocumentLink(url);
      expect(link.kind).toBe('drive-file');
      if (link.kind === 'drive-file') expect(link.previewUrl).toBe(`https://drive.google.com/file/d/${id}/preview`);
    }
  });

  it('recognises Drive folders and Google Docs', () => {
    expect(parseDocumentLink(`https://drive.google.com/drive/folders/${id}`).kind).toBe('drive-folder');
    expect(parseDocumentLink(`https://drive.google.com/drive/u/0/folders/${id}`).kind).toBe('drive-folder');
    const doc = parseDocumentLink(`https://docs.google.com/document/d/${id}/edit`);
    expect(doc.kind).toBe('google-doc');
    if (doc.kind === 'google-doc') expect(doc.previewUrl).toBe(`https://docs.google.com/document/d/${id}/preview`);
  });

  it('treats other https links as external and rejects the rest', () => {
    const ext = parseDocumentLink('https://www.example.org/notes.pdf');
    expect(ext.kind).toBe('external');
    expect(openLinkLabel(ext)).toBe('Open on example.org');
    expect(parseDocumentLink('http://drive.google.com/file/d/x').kind).toBe('invalid');
    expect(parseDocumentLink('not a url').kind).toBe('invalid');
    // A look-alike host is not Drive.
    expect(parseDocumentLink(`https://drive.google.com.evil.example/file/d/${id}/view`).kind).toBe('external');
  });
});

describe('signed-in paths (proxy redirect)', () => {
  it('covers the account, reviewer and admin areas only', () => {
    expect(isSignedInPath('/dashboard')).toBe(true);
    expect(isSignedInPath('/admin/submissions/x')).toBe(true);
    expect(isSignedInPath('/reviewer')).toBe(true);
    expect(isSignedInPath('/my-submissions/abc/edit')).toBe(true);
    expect(isSignedInPath('/resources')).toBe(false);
    expect(isSignedInPath('/submit')).toBe(false);
    expect(isSignedInPath('/administrator-guide')).toBe(false);
  });
});

describe('auth validation', () => {
  it('checks emails and names', () => {
    expect(validateEmail('student@mnnit.ac.in')).toBeNull();
    expect(validateEmail('not-an-email')).not.toBeNull();
    expect(validateDisplayName('  ')).not.toBeNull();
    expect(validateDisplayName('x'.repeat(81))).not.toBeNull();
  });

  it('requires a reasonable password that matches its confirmation', () => {
    expect(validateNewPassword('short1', 'short1').password).toBeDefined();
    expect(validateNewPassword('lettersonly', 'lettersonly').password).toBeDefined();
    expect(validateNewPassword('goodpass123', 'goodpass124').confirmPassword).toBeDefined();
    expect(validateNewPassword('goodpass123', 'goodpass123')).toEqual({});
  });
});

describe('ids and published rows', () => {
  it('accepts only uuids', () => {
    expect(isUuid('6f1c2a7e-3b4d-4c5e-8f90-1a2b3c4d5e6f')).toBe(true);
    expect(isUuid("1' or '1'='1")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });

  it('maps a published row onto the catalog and marks it reviewed', () => {
    const subject = SUBJECTS[0];
    const item = toResourceItem(
      {
        id: 'r1',
        subject_id: subject.id,
        title: 'Unit 1 notes',
        description: '',
        category: 'notes',
        source_url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view',
        status: 'published',
        contributor_name: null,
        published_at: '2026-10-20T10:00:00Z',
        created_at: '2026-10-20T10:00:00Z',
        updated_at: '2026-10-20T10:00:00Z',
      },
      SUBJECTS
    );
    expect(item).not.toBeNull();
    expect(item?.isDemo).toBe(false);
    expect(item?.verified).toBe(true);
    expect(item?.branchId).toBe(subject.branchId);
    expect(item?.author).toBe('Anonymous contributor');
    expect(item?.uploadedAt).toBe('2026-10-20');
  });

  it('drops rows whose subject is not in the catalog', () => {
    const row = { subject_id: 'sub_zzzzzzzzzz' } as Parameters<typeof toResourceItem>[0];
    expect(toResourceItem(row, SUBJECTS)).toBeNull();
  });
});
