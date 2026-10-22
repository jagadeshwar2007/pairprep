import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';

type Row = Record<string, string>;
type AliasFile = { aliases: Record<string, string>; retired: string[] };
interface Side {
  rows: Row[];
  fields: string[];
  aliasFile: AliasFile | null;
}

const require = createRequire(import.meta.url);
const { checkConsistency, checkAgainstBase } = require('../scripts/check_subject_uid_immutability.js') as {
  checkConsistency: (rows: Row[], aliasFile: AliasFile) => string[];
  checkAgainstBase: (base: Side, current: Side & { aliasFile: AliasFile }) => string[];
};

const ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts', 'check_subject_uid_immutability.js');
const BASE_FIELDS = ['branch', 'semester', 'year', 'order', 'course_code', 'title'];
const FIELDS = [...BASE_FIELDS, 'subject_uid', 'legacy_id'];

const row = (over: Partial<Row> = {}): Row => ({
  branch: 'Computer Science & Engineering',
  semester: '3',
  year: '2',
  order: '1',
  course_code: 'CSN13400',
  title: 'Analysis of Algorithms',
  subject_uid: 'sub_aaaaaaaaaa',
  legacy_id: 'cse-sem3-ord1-csn13400',
  ...over,
});
const second = () =>
  row({ order: '2', course_code: '', title: 'Extra Academic Activity-B', subject_uid: 'sub_bbbbbbbbbb', legacy_id: 'cse-sem3-ord2-extra-academic-activity-b' });

const aliasesFor = (rows: Row[]): AliasFile => ({
  aliases: Object.fromEntries(rows.map((r) => [r.legacy_id, r.subject_uid])),
  retired: [],
});
const side = (rows: Row[], aliasFile: AliasFile | null = aliasesFor(rows), fields = FIELDS): Side => ({ rows, fields, aliasFile });
const current = (rows: Row[], aliasFile: AliasFile = aliasesFor(rows)) => side(rows, aliasFile) as Side & { aliasFile: AliasFile };

describe('consistency of the working tree', () => {
  const rows = [row(), second()];
  it('accepts consistent data', () => {
    expect(checkConsistency(rows, aliasesFor(rows))).toEqual([]);
  });
  it('rejects malformed, missing and duplicate uids', () => {
    expect(checkConsistency([row({ subject_uid: 'sub_SHORT' })], aliasesFor([row()])).join()).toMatch(/invalid subject_uid/);
    expect(checkConsistency([row({ subject_uid: '' })], aliasesFor([row()])).join()).toMatch(/invalid subject_uid/);
    const dup = [row(), { ...second(), subject_uid: 'sub_aaaaaaaaaa' }];
    expect(checkConsistency(dup, aliasesFor(dup)).join()).toMatch(/duplicate subject_uid/);
  });
  it('rejects a missing or duplicate legacy_id', () => {
    expect(checkConsistency([row({ legacy_id: '' })], { aliases: {}, retired: [] }).join()).toMatch(/missing legacy_id/);
    const dup = [row(), { ...second(), legacy_id: row().legacy_id }];
    expect(checkConsistency(dup, aliasesFor(dup)).join()).toMatch(/duplicate legacy_id/);
  });
  it('rejects an alias file that disagrees with the CSV, in either direction', () => {
    const wrong = aliasesFor(rows);
    wrong.aliases[rows[0].legacy_id] = 'sub_zzzzzzzzzz';
    expect(checkConsistency(rows, wrong).join()).toMatch(/alias file maps/);
    const extra = aliasesFor(rows);
    extra.aliases['cse-sem9-ord1-ghost'] = 'sub_cccccccccc';
    expect(checkConsistency(rows, extra).join()).toMatch(/has no CSV row/);
  });
  it('rejects a retired uid that is back in use', () => {
    const a = aliasesFor(rows);
    a.retired = ['sub_aaaaaaaaaa'];
    expect(checkConsistency(rows, a).join()).toMatch(/retired uid sub_aaaaaaaaaa is in use again/);
  });
});

describe('history check when the base already has uids', () => {
  const baseRows = [row(), second()];
  const base = side(baseRows);

  it('passes when nothing issued has changed, and allows new subjects', () => {
    const added = row({ order: '3', title: 'New', subject_uid: 'sub_dddddddddd', legacy_id: 'cse-sem3-ord3-new' });
    expect(checkAgainstBase(base, current(baseRows))).toEqual([]);
    expect(checkAgainstBase(base, current([...baseRows, added]))).toEqual([]);
  });
  it('allows edits to code, title, order and semester (uid stays)', () => {
    const edited = baseRows.map((r) => ({ ...r, course_code: 'ZZ', title: 'Renamed', order: '9', semester: '4' }));
    expect(checkAgainstBase(base, current(edited))).toEqual([]);
  });
  it('fails when a uid disappears without being retired, and allows it once retired', () => {
    const gone = [baseRows[0]];
    expect(checkAgainstBase(base, current(gone)).join()).toMatch(/removed but is not listed in "retired"/);
    const a = aliasesFor(baseRows);
    a.retired = ['sub_bbbbbbbbbb'];
    expect(checkAgainstBase(base, current(gone, a)).join()).not.toMatch(/removed but is not listed/);
  });
  it('fails when a uid changes its legacy_id or branch', () => {
    expect(checkAgainstBase(base, current([row({ legacy_id: 'x' }), baseRows[1]])).join()).toMatch(/legacy_id changed/);
    expect(checkAgainstBase(base, current([row({ branch: 'Civil Engineering' }), baseRows[1]])).join()).toMatch(/moved from branch/);
  });
  it('fails when an existing alias is changed or removed, or a retired entry is dropped', () => {
    const changed = aliasesFor(baseRows);
    changed.aliases[baseRows[0].legacy_id] = 'sub_zzzzzzzzzz';
    expect(checkAgainstBase(base, current(baseRows, changed)).join()).toMatch(/alias .* changed or removed/);
    const withRetired = side(baseRows, { ...aliasesFor(baseRows), retired: ['sub_eeeeeeeeee'] });
    expect(checkAgainstBase(withRetired, current(baseRows)).join()).toMatch(/dropped from "retired"/);
  });
});

describe('history check against a pre-migration base', () => {
  const preRows = [
    { branch: 'Computer Science & Engineering', semester: '3', year: '2', order: '1', course_code: 'CSN13400', title: 'Analysis of Algorithms' },
    { branch: 'Computer Science & Engineering', semester: '3', year: '2', order: '2', course_code: '', title: 'Extra Academic Activity-B' },
  ];
  const pre = side(preRows, null, BASE_FIELDS);

  it('passes for a faithful migration (legacy ids recomputed with the frozen formula)', () => {
    expect(checkAgainstBase(pre, current([row(), second()]))).toEqual([]);
  });
  it('fails if any original value was altered during migration', () => {
    expect(checkAgainstBase(pre, current([row({ title: 'Changed' }), second()])).join()).toMatch(/original column "title" changed/);
  });
  it('fails if a row was dropped or one was added', () => {
    expect(checkAgainstBase(pre, current([row()])).join()).toMatch(/has no matching current row/);
    const extra = row({ order: '5', title: 'Extra', subject_uid: 'sub_ffffffffff', legacy_id: 'cse-sem3-ord5-extra' });
    expect(checkAgainstBase(pre, current([row(), second(), extra])).join()).toMatch(/does not exist in the pre-migration base/);
  });
});

describe('command line behaviour', () => {
  const run = (...args: string[]) => {
    const r = spawnSync('node', [SCRIPT, ...args], { cwd: ROOT, encoding: 'utf8' });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };

  it('passes the working tree consistency check and only warns when the base is unavailable', () => {
    const r = run('--base', 'definitely/not-a-ref');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/Consistency of the working tree: ok \(446 subjects\)/);
    expect(r.out).toMatch(/History check skipped/);
  });
  it('fails with --strict when the base is unavailable (so a shallow CI clone cannot disable the guard)', () => {
    expect(run('--base', 'definitely/not-a-ref', '--strict').code).toBe(2);
  });

  // Uses real Git history when it is present locally; skipped (not failed) where the tag does not exist.
  const tagAvailable = (() => {
    try {
      execFileSync('git', ['rev-parse', '--verify', '--quiet', 'pre-subject-uid-migration^{commit}'], { cwd: ROOT, stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  })();
  it.skipIf(!tagAvailable)('the real data is a faithful migration of the pre-migration tag (all 446 rows, no value changed)', () => {
    const r = run('--base', 'pre-subject-uid-migration', '--strict');
    expect(r.out).toMatch(/pre-migration base\): ok/);
    expect(r.code).toBe(0);
  });
});
