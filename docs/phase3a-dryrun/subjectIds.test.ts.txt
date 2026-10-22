import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import Papa from 'papaparse';
import { SUBJECTS } from '@/data/academicData';
import { DEMO_RESOURCES } from '@/data/resourcesData';
import { DEMO_PRACTICE_QUESTIONS, PRACTICE_SUBJECTS } from '@/data/practiceQuestionsData';
import { EMPTY_FILTERS, parseFilters, resolveSubjectId, searchSubjects } from '@/lib/library';
import nextConfig from '../next.config';
import aliasFile from '../data/subject-id-aliases.json';
import preLinks from './fixtures/pre-migration-links.json';

const require = createRequire(import.meta.url);
const { build } = require('../scripts/generate_subjects_data.js') as {
  build: (csv: string) => { subjects: Array<{ id: string; legacyIds: string[] }>; tsContent: string };
};

const ROOT = path.resolve(__dirname, '..');
const CSV_PATH = path.join(ROOT, 'data', 'mnnit_btech_subjects.csv');
const csvText = fs.readFileSync(CSV_PATH, 'utf8');
const parsed = Papa.parse<Record<string, string>>(csvText, { header: true, skipEmptyLines: true });
const rows = parsed.data;
const aliases = aliasFile.aliases as Record<string, string>;
const UID = /^sub_[a-z2-7]{10}$/;

const toCsv = (data: Array<Record<string, string>>) =>
  Papa.unparse({ fields: parsed.meta.fields ?? [], data }, { newline: '\r\n' }) + '\r\n';
/** legacy_id -> built id; the legacy_id column is only a stable row key inside these tests. */
const idByRow = (csv: string) => {
  const { subjects } = build(csv);
  return Object.fromEntries(subjects.map((s) => [s.legacyIds[0], s.id]));
};
const baseline = idByRow(csvText);

// deterministic shuffle so failures are reproducible
function shuffle<T>(arr: T[], seed = 12345): T[] {
  const a = [...arr];
  let x = seed;
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

describe('every subject record is preserved', () => {
  it('keeps all 446 records, each with a well-formed unique id', () => {
    expect(SUBJECTS).toHaveLength(446);
    expect(rows).toHaveLength(446);
    const ids = SUBJECTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(446);
    ids.forEach((id) => expect(id).toMatch(UID));
  });

  it('generated data is in sync with the CSV (ids, order and bytes)', () => {
    const built = build(csvText);
    expect(built.subjects.map((s) => s.id)).toEqual(SUBJECTS.map((s) => s.id));
    const committed = fs.readFileSync(path.join(ROOT, 'src', 'data', 'mnnitSubjectsData.ts'), 'utf8');
    expect(committed.replace(/\r\n/g, '\n')).toBe(built.tsContent.replace(/\r\n/g, '\n'));
  });

  it('never merges records: both CSE semester-2 Data Structures records exist with different ids', () => {
    const a = SUBJECTS.find((s) => s.courseCode === 'CSN12401' && s.branchId === 'cse');
    const b = SUBJECTS.find((s) => s.courseCode === 'CSN12101' && s.branchId === 'cse');
    expect(a && b && a.id !== b.id).toBe(true);
  });
});

describe('alias table', () => {
  it('is a complete one-to-one map from legacy ids to existing subjects', () => {
    const entries = Object.entries(aliases);
    expect(entries).toHaveLength(446);
    expect(new Set(Object.values(aliases)).size).toBe(446);
    const subjectIds = new Set(SUBJECTS.map((s) => s.id));
    entries.forEach(([legacy, uid]) => {
      expect(uid, legacy).toMatch(UID);
      expect(subjectIds.has(uid), `${legacy} -> ${uid} does not exist`).toBe(true);
    });
  });

  it('agrees with the CSV columns and with each subject record', () => {
    rows.forEach((r) => expect(aliases[r.legacy_id], r.legacy_id).toBe(r.subject_uid));
    SUBJECTS.forEach((s) => expect(aliases[s.legacyIds![0]]).toBe(s.id));
  });

  it('no retired id is reused', () => {
    const subjectIds = new Set(SUBJECTS.map((s) => s.id));
    (aliasFile.retired as string[]).forEach((id) => expect(subjectIds.has(id)).toBe(false));
  });
});

describe('ids do not change when the data around them changes', () => {
  it('row order', () => {
    expect(idByRow(toCsv(shuffle(rows)))).toEqual(baseline);
  });

  it('the CSV order column', () => {
    const reversed = rows.map((r) => ({ ...r, order: String(1000 - Number(r.order)) }));
    expect(idByRow(toCsv(reversed))).toEqual(baseline);
  });

  it('subject titles', () => {
    expect(idByRow(toCsv(rows.map((r) => ({ ...r, title: `Edited ${r.title}` }))))).toEqual(baseline);
  });

  it('adding a missing course code (test-only value, never written to real data)', () => {
    expect(rows.some((r) => !r.course_code)).toBe(true);
    const filled = rows.map((r) => (r.course_code ? r : { ...r, course_code: 'TST99999' }));
    expect(idByRow(toCsv(filled))).toEqual(baseline);
  });

  it('correcting an existing course code', () => {
    const fixed = rows.map((r) => (r.course_code ? { ...r, course_code: r.course_code + 'X' } : r));
    expect(idByRow(toCsv(fixed))).toEqual(baseline);
  });

  it('moving a subject to another semester', () => {
    const moved = rows.map((r) => ({ ...r, semester: r.semester === '8' ? '7' : r.semester }));
    expect(idByRow(toCsv(moved))).toEqual(baseline);
  });
});

describe('the generator refuses bad identity data', () => {
  const rowsWith = (mut: (r: Array<Record<string, string>>) => void) => {
    const copy = rows.map((r) => ({ ...r }));
    mut(copy);
    return toCsv(copy);
  };
  it('missing uid', () => expect(() => build(rowsWith((r) => (r[5].subject_uid = '')))).toThrow(/subject_uid/));
  it('malformed uid', () => expect(() => build(rowsWith((r) => (r[5].subject_uid = 'sub_SHORT')))).toThrow(/subject_uid/));
  it('duplicate uid', () => expect(() => build(rowsWith((r) => (r[7].subject_uid = r[6].subject_uid)))).toThrow(/Duplicate subject_uid/));
});

describe('resource and practice-question links survive the migration', () => {
  const subjectIds = new Set(SUBJECTS.map((s) => s.id));

  it('every pre-migration link maps through the alias table to the current link (nothing re-pointed)', () => {
    expect(Object.keys(preLinks.resources)).toHaveLength(16);
    expect(Object.keys(preLinks.questions)).toHaveLength(5);
    DEMO_RESOURCES.forEach((r) => {
      const legacy = (preLinks.resources as Record<string, string>)[r.id];
      expect(legacy, `${r.id} missing from fixture`).toBeTruthy();
      expect(r.subjectId, r.id).toBe(aliases[legacy]);
    });
    DEMO_PRACTICE_QUESTIONS.forEach((q) => {
      const legacy = (preLinks.questions as Record<string, string>)[q.id];
      expect(legacy, `${q.id} missing from fixture`).toBeTruthy();
      expect(q.subjectId, q.id).toBe(aliases[legacy]);
    });
  });

  it('every reference points at an existing subject', () => {
    DEMO_RESOURCES.forEach((r) => expect(subjectIds.has(r.subjectId), r.id).toBe(true));
    DEMO_PRACTICE_QUESTIONS.forEach((q) => expect(subjectIds.has(q.subjectId), q.id).toBe(true));
    PRACTICE_SUBJECTS.forEach((p) => expect(subjectIds.has(p.subjectId), p.label).toBe(true));
  });

  it('nothing is marked verified; every link carries an explicit mapping status', () => {
    [...DEMO_RESOURCES, ...DEMO_PRACTICE_QUESTIONS].forEach((x) => {
      expect(x.subjectMapping, x.id).toBeDefined();
      expect(x.subjectMapping!.status, x.id).not.toBe('verified');
    });
  });

  it('the Data Structures links are flagged unresolved and stay on the original record', () => {
    const csn12401 = aliases['cse-sem2-ord4-csn12401'];
    const csn12101 = aliases['cse-sem2-ord5-csn12101'];
    const res = DEMO_RESOURCES.filter((r) => r.subjectMapping!.status === 'unresolved');
    const qs = DEMO_PRACTICE_QUESTIONS.filter((q) => q.subjectMapping!.status === 'unresolved');
    expect(res).toHaveLength(8);
    expect(qs).toHaveLength(3);
    [...res, ...qs].forEach((x) => {
      expect(x.subjectId).toBe(csn12401);
      expect(x.subjectMapping!.note).toMatch(/undecided/i);
    });
    expect([...DEMO_RESOURCES, ...DEMO_PRACTICE_QUESTIONS].some((x) => x.subjectId === csn12101)).toBe(false);
  });
});

describe('old ids and urls keep working', () => {
  it('resolveSubjectId maps legacy ids, keeps current ids, passes unknown values through', () => {
    expect(resolveSubjectId('cse-sem4-ord2-csn14401')).toBe(aliases['cse-sem4-ord2-csn14401']);
    const uid = SUBJECTS[0].id;
    expect(resolveSubjectId(uid)).toBe(uid);
    expect(resolveSubjectId('nope')).toBe('nope');
    expect(resolveSubjectId('')).toBe('');
  });

  it('a legacy ?subject= value selects the same subject as the new id', () => {
    const legacy = parseFilters(new URLSearchParams({ subject: 'cse-sem4-ord2-csn14401' }));
    const current = parseFilters(new URLSearchParams({ subject: aliases['cse-sem4-ord2-csn14401'] }));
    expect(legacy.subject).toBe(current.subject);
    expect(searchSubjects(SUBJECTS, DEMO_RESOURCES, legacy).map((r) => r.subject.id)).toEqual([current.subject]);
  });

  it('next.config redirects every legacy subject url permanently to the right new url', async () => {
    const rules = await nextConfig.redirects!();
    expect(rules).toHaveLength(446);
    const subjectIds = new Set(SUBJECTS.map((s) => s.id));
    rules.forEach((r) => {
      expect(r.permanent).toBe(true);
      const legacy = r.source.split('/').pop()!;
      const uid = r.destination.split('/').pop()!;
      expect(aliases[legacy], legacy).toBe(uid);
      expect(subjectIds.has(uid)).toBe(true);
      expect(r.source.replace(legacy, '')).toBe(r.destination.replace(uid, ''));
    });
  });
});

describe('behaviour that must not change', () => {
  it('default subject ordering is identical to the pre-migration ordering', () => {
    const toLegacy = new Map(SUBJECTS.map((s) => [s.id, s.legacyIds![0]]));
    const before = [...SUBJECTS]
      .sort((a, b) => a.semester - b.semester || (a.order ?? 0) - (b.order ?? 0) || toLegacy.get(a.id)!.localeCompare(toLegacy.get(b.id)!))
      .map((s) => s.id);
    const after = searchSubjects(SUBJECTS, DEMO_RESOURCES, EMPTY_FILTERS).map((r) => r.subject.id);
    expect(after).toEqual(before);
  });

  it('application source never derives ids at runtime', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name) && /createHash|sha256|randomUUID|nanoid|from 'node:crypto'|from "crypto"/.test(fs.readFileSync(p, 'utf8'))) {
          offenders.push(p);
        }
      }
    };
    walk(path.join(ROOT, 'src'));
    expect(offenders).toEqual([]);
  });
});
