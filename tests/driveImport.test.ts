import { describe, expect, it } from 'vitest';
import { SUBJECTS } from '@/data/academicData';
import {
  IMPORT_MAX_ROWS,
  IMPORT_TEMPLATE,
  linkKey,
  matchBranch,
  matchCategory,
  matchSubject,
  parseImportCsv,
  summarizeImport,
} from '@/lib/driveImport';

const HEADER = 'link,title,type,branch,semester,subject,description,credit';
const DRIVE = (id: string) => `https://drive.google.com/file/d/${id}/view?usp=sharing`;
const chem = SUBJECTS.find((s) => s.id === 'sub_jevmo2uc7k')!; // CSE semester 1, CYN11502 Chemistry

describe('column values', () => {
  it('matches branches by id, code or name', () => {
    expect(matchBranch('cse')?.id).toBe('cse');
    expect(matchBranch('CSE')?.id).toBe('cse');
    expect(matchBranch('Computer Science & Engineering')?.id).toBe('cse');
    expect(matchBranch('Astrology')).toBeUndefined();
  });

  it('matches resource types by key, label or common name', () => {
    expect(matchCategory('notes')).toBe('notes');
    expect(matchCategory('Previous-Year Questions')).toBe('pyq');
    expect(matchCategory('PYQ')).toBe('pyq');
    expect(matchCategory('End Sem')).toBe('endsem');
    expect(matchCategory('lab manual')).toBe('lab');
    expect(matchCategory('poster')).toBeUndefined();
  });

  it('matches subjects only within the given branch and semester', () => {
    expect(matchSubject('CYN11502', 'cse', 1)?.id).toBe(chem.id);
    expect(matchSubject('cyn 11502', 'cse', 1)?.id).toBe(chem.id);
    expect(matchSubject('Chemistry', 'cse', 1)?.id).toBe(chem.id);
    expect(matchSubject(chem.id, 'cse', 1)?.id).toBe(chem.id);
    expect(matchSubject('cse-sem1-ord1-cyn11502', 'cse', 1)?.id).toBe(chem.id); // an old id still resolves
    expect(matchSubject('CYN11502', 'cse', 3)).toBeUndefined();
  });

  it('treats different spellings of the same Drive file as one document', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUv';
    expect(linkKey(DRIVE(id))).toBe(linkKey(`https://drive.google.com/open?id=${id}`));
    expect(linkKey('https://example.org/a.pdf#page=2')).toBe(linkKey('https://example.org/a.pdf'));
  });
});

describe('parseImportCsv', () => {
  it('turns a valid row into a ready draft for the catalog subject', () => {
    const { rows, fileErrors } = parseImportCsv(`${HEADER}\n${DRIVE('1AbCdEfGhIjKlMnOpQrStUv')},Chemistry unit 1 notes,notes,CSE,1,CYN11502,Unit 1,SMP CSE`);
    expect(fileErrors).toEqual([]);
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row.status).toBe('ready');
    expect(row.line).toBe(2);
    expect(row.draft).toMatchObject({
      branch: 'cse',
      semester: '1',
      year: 'first-year',
      subject: chem.id,
      category: 'notes',
      contributor: 'SMP CSE',
      description: 'Unit 1',
    });
  });

  it('accepts header aliases, a BOM and "Sem 3" style semesters', () => {
    const csv = `﻿URL,Name,Category,Department,Sem,Course Code\n${DRIVE('1AbCdEfGhIjKlMnOpQrStUv')},Chemistry notes,Study Notes,cse,Sem 1,CYN11502`;
    const { rows, fileErrors } = parseImportCsv(csv);
    expect(fileErrors).toEqual([]);
    expect(rows[0].status).toBe('ready');
  });

  it('keeps an unknown subject as free text for an administrator to match', () => {
    const { rows } = parseImportCsv(`${HEADER}\n${DRIVE('1AbCdEfGhIjKlMnOpQrStUv')},Mystery course notes,notes,CSE,1,XYZ999 Mystery`);
    expect(rows[0].status).toBe('ready');
    expect(rows[0].draft.subject).toBe('other');
    expect(rows[0].draft.customSubject).toBe('XYZ999 Mystery');
    expect(rows[0].notes.join(' ')).toMatch(/administrator will match/);
  });

  it('explains every problem in the column’s own terms', () => {
    const { rows } = parseImportCsv(`${HEADER}\nhttp://insecure.example/x,Hi,poster,Astrology,9,`);
    const problems = rows[0].problems.join(' | ');
    expect(rows[0].status).toBe('invalid');
    expect(problems).toMatch(/branch: "Astrology"/);
    expect(problems).toMatch(/type: "poster"/);
    expect(problems).toMatch(/semester: "9"/);
    expect(problems).toMatch(/title:/);
    expect(problems).toMatch(/link:/);
    // One message per column, not one per internal field.
    expect(rows[0].problems.filter((p) => p.startsWith('semester:'))).toHaveLength(1);
  });

  it('requires a subject when the catalog lists subjects for that semester', () => {
    const { rows } = parseImportCsv(`${HEADER}\n${DRIVE('1AbCdEfGhIjKlMnOpQrStUv')},Chemistry notes,notes,CSE,1,`);
    expect(rows[0].status).toBe('invalid');
    expect(rows[0].problems.join(' ')).toMatch(/subject: Add the course code/);
  });

  it('skips the same document twice in a file and documents already submitted', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUv';
    const other = '1ZyXwVuTsRqPoNmLkJiHgFe';
    const csv = [
      HEADER,
      `${DRIVE(id)},Chemistry notes A,notes,CSE,1,CYN11502`,
      `https://drive.google.com/open?id=${id},Chemistry notes B,notes,CSE,1,CYN11502`,
      `${DRIVE(other)},Chemistry notes C,notes,CSE,1,CYN11502`,
    ].join('\n');
    const { rows } = parseImportCsv(csv, [{ url: DRIVE(other), status: 'in_review' }]);
    expect(rows.map((r) => r.status)).toEqual(['ready', 'duplicate', 'duplicate']);
    expect(rows[1].notes.join(' ')).toMatch(/row 2/);
    expect(rows[2].notes.join(' ')).toMatch(/already submitted .*in review/);
    expect(summarizeImport(rows)).toEqual({ ready: 1, invalid: 0, duplicate: 2 });
  });

  it('lets a withdrawn document be submitted again', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUv';
    const { rows } = parseImportCsv(`${HEADER}\n${DRIVE(id)},Chemistry notes,notes,CSE,1,CYN11502`, [{ url: DRIVE(id), status: 'withdrawn' }]);
    expect(rows[0].status).toBe('ready');
  });

  it('does not let a broken row hide a good copy of the same link below it', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUv';
    const { rows } = parseImportCsv(`${HEADER}\n${DRIVE(id)},Hi,notes,CSE,1,CYN11502\n${DRIVE(id)},Chemistry notes,notes,CSE,1,CYN11502`);
    expect(rows.map((r) => r.status)).toEqual(['invalid', 'ready']);
  });

  it('rejects files with missing columns, no rows, or too many rows', () => {
    expect(parseImportCsv('').fileErrors[0]).toMatch(/empty/);
    expect(parseImportCsv('title,type\nA,notes').fileErrors[0]).toMatch(/Missing columns: link, branch, semester/);
    expect(parseImportCsv(IMPORT_TEMPLATE).fileErrors[0]).toMatch(/no resources/);
    const many = [HEADER, ...Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, i) => `${DRIVE(`1AbCdEfGhIjKl${String(i).padStart(6, '0')}`)},Notes ${i} long,notes,CSE,1,CYN11502`)];
    expect(parseImportCsv(many.join('\n')).fileErrors[0]).toMatch(/at most/);
  });

  it('notes when a link will not get a Drive preview', () => {
    const { rows } = parseImportCsv(`${HEADER}\nhttps://example.org/chem.pdf,Chemistry notes,notes,CSE,1,CYN11502`);
    expect(rows[0].status).toBe('ready');
    expect(rows[0].notes.join(' ')).toMatch(/Not a Google Drive link/);
  });
});
