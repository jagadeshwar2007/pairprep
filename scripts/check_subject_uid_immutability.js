#!/usr/bin/env node
/**
 * Subject-ID immutability check.
 *
 * Guarantees that permanent subject ids (`subject_uid`) are never silently changed, reused or lost:
 *
 *   1. Internal consistency of the working tree (always): uid format and uniqueness, `legacy_id` present and
 *      unique, `data/subject-id-aliases.json` agrees exactly with the CSV columns, no retired uid in use.
 *   2. History check against a base Git ref (when the ref can be resolved):
 *        - base already has uids  -> every base uid must still exist with the same branch and legacy_id, or be
 *          listed in `retired`; existing aliases and retired entries may not change or disappear.
 *        - base is pre-migration  -> every base row must map (through the frozen legacy-id formula) to exactly one
 *          current row with all original column values unchanged; no row may be added or dropped.
 *
 * Usage:
 *   node scripts/check_subject_uid_immutability.js [--base <git-ref>] [--strict]
 *   npm run check:subject-uids -- --base origin/main --strict
 *
 * Base ref resolution: --base, else $SUBJECT_UID_BASE_REF, else the first that exists of origin/main, main.
 *
 * Exit codes: 0 = ok (or history check skipped, see --strict), 1 = violation found, 2 = base unavailable under --strict.
 *
 * Git-history requirements: the history check needs the base commit to be present locally. In CI, fetch full
 * history or at least the base branch (for example `actions/checkout` with `fetch-depth: 0`). Without it the
 * script still runs check 1 and, WITHOUT --strict, only warns that check 2 was skipped. CI should pass --strict so
 * a shallow clone cannot silently disable the guard.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const Papa = require('papaparse');
const { legacyId } = require('./migrate_subject_uids.js');

const ROOT = path.join(__dirname, '..');
const CSV_REL = 'data/mnnit_btech_subjects.csv';
const ALIAS_REL = 'data/subject-id-aliases.json';
const UID_RE = /^sub_[a-z2-7]{10}$/;

function parseCsv(text) {
  const parsed = Papa.parse(text, { header: true, skipEmptyLines: true });
  return { rows: parsed.data, fields: parsed.meta.fields || [] };
}

/** Check 1: the working tree is internally consistent. */
function checkConsistency(rows, aliasFile) {
  const errors = [];
  const aliases = aliasFile.aliases || {};
  const retired = aliasFile.retired || [];
  const uids = new Set();
  const legacies = new Set();

  rows.forEach((r, i) => {
    const where = `row ${i + 2} (${r.branch} sem ${r.semester} "${r.title}")`;
    if (!UID_RE.test(r.subject_uid || '')) errors.push(`${where}: invalid subject_uid "${r.subject_uid}"`);
    else if (uids.has(r.subject_uid)) errors.push(`${where}: duplicate subject_uid ${r.subject_uid}`);
    uids.add(r.subject_uid);
    if (!r.legacy_id) errors.push(`${where}: missing legacy_id`);
    else if (legacies.has(r.legacy_id)) errors.push(`${where}: duplicate legacy_id ${r.legacy_id}`);
    legacies.add(r.legacy_id);
    if (aliases[r.legacy_id] !== r.subject_uid) {
      errors.push(`${where}: alias file maps ${r.legacy_id} to ${aliases[r.legacy_id]}, CSV says ${r.subject_uid}`);
    }
  });
  Object.keys(aliases).forEach((legacy) => {
    if (!legacies.has(legacy)) errors.push(`alias for ${legacy} has no CSV row (rows are never deleted silently)`);
  });
  retired.forEach((uid) => {
    if (!UID_RE.test(uid)) errors.push(`retired entry "${uid}" is not a valid uid`);
    if (uids.has(uid)) errors.push(`retired uid ${uid} is in use again; retired ids must never be reissued`);
  });
  return errors;
}

/** Check 2: nothing already issued has changed or vanished. Pure function; git I/O lives in main(). */
function checkAgainstBase(base, current) {
  const errors = [];
  const curByUid = new Map(current.rows.map((r) => [r.subject_uid, r]));
  const curRetired = new Set(current.aliasFile.retired || []);
  const curAliases = current.aliasFile.aliases || {};

  if (base.fields.includes('subject_uid')) {
    base.rows.forEach((b) => {
      const c = curByUid.get(b.subject_uid);
      if (!c) {
        if (!curRetired.has(b.subject_uid)) {
          errors.push(`uid ${b.subject_uid} (${b.branch} sem ${b.semester} "${b.title}") was removed but is not listed in "retired"`);
        }
        return;
      }
      if (c.branch !== b.branch) errors.push(`uid ${b.subject_uid} moved from branch "${b.branch}" to "${c.branch}"; a branch change needs a new uid`);
      if (c.legacy_id !== b.legacy_id) errors.push(`uid ${b.subject_uid} legacy_id changed from ${b.legacy_id} to ${c.legacy_id}`);
    });
    const baseAliases = (base.aliasFile && base.aliasFile.aliases) || {};
    Object.entries(baseAliases).forEach(([legacy, uid]) => {
      if (curAliases[legacy] !== uid) errors.push(`alias ${legacy} changed or removed (was ${uid}, now ${curAliases[legacy]})`);
    });
    ((base.aliasFile && base.aliasFile.retired) || []).forEach((uid) => {
      if (!curRetired.has(uid)) errors.push(`retired uid ${uid} was dropped from "retired"`);
    });
    return errors;
  }

  // Base is pre-migration: recompute each base row's legacy id and require a one-to-one match with unchanged values.
  const originalFields = base.fields;
  const curByLegacy = new Map(current.rows.map((r) => [r.legacy_id, r]));
  const seen = new Set();
  base.rows.forEach((b, i) => {
    const legacy = legacyId(b);
    seen.add(legacy);
    const c = curByLegacy.get(legacy);
    if (!c) {
      errors.push(`base row ${i + 2} (${legacy}) has no matching current row`);
      return;
    }
    originalFields.forEach((f) => {
      if ((b[f] ?? '') !== (c[f] ?? '')) errors.push(`${legacy}: original column "${f}" changed ("${b[f]}" -> "${c[f]}")`);
    });
  });
  current.rows.forEach((c) => {
    if (!seen.has(c.legacy_id)) errors.push(`current row ${c.legacy_id} does not exist in the pre-migration base`);
  });
  return errors;
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function resolveBase(explicit) {
  const candidates = explicit ? [explicit] : ['origin/main', 'main'];
  for (const ref of candidates) {
    try {
      git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
      return ref;
    } catch {
      /* try the next candidate */
    }
  }
  return null;
}

function show(ref, rel) {
  try {
    return git(['show', `${ref}:${rel}`]);
  } catch {
    return null;
  }
}

function main(argv) {
  const strict = argv.includes('--strict');
  const bi = argv.indexOf('--base');
  const explicit = bi >= 0 ? argv[bi + 1] : process.env.SUBJECT_UID_BASE_REF || '';

  const current = {
    ...parseCsv(fs.readFileSync(path.join(ROOT, CSV_REL), 'utf8')),
    aliasFile: JSON.parse(fs.readFileSync(path.join(ROOT, ALIAS_REL), 'utf8')),
  };

  const errors = checkConsistency(current.rows, current.aliasFile);
  console.log(`[1/2] Consistency of the working tree: ${errors.length === 0 ? 'ok' : errors.length + ' problem(s)'} (${current.rows.length} subjects)`);

  let skipped = null;
  const ref = resolveBase(explicit);
  if (!ref) {
    skipped = explicit
      ? `base ref "${explicit}" could not be resolved`
      : 'no base ref found (looked for origin/main and main); is this a shallow clone or a repo without those refs?';
  } else {
    const baseCsv = show(ref, CSV_REL);
    if (baseCsv === null) {
      console.log(`[2/2] ${CSV_REL} does not exist at ${ref}; nothing to protect yet.`);
    } else {
      const baseAliasText = show(ref, ALIAS_REL);
      const base = { ...parseCsv(baseCsv), aliasFile: baseAliasText ? JSON.parse(baseAliasText) : null };
      const historyErrors = checkAgainstBase(base, current);
      const mode = base.fields.includes('subject_uid') ? 'ids already issued' : 'pre-migration base';
      console.log(`[2/2] History check against ${ref} (${mode}): ${historyErrors.length === 0 ? 'ok' : historyErrors.length + ' problem(s)'}`);
      errors.push(...historyErrors);
    }
  }

  if (errors.length) {
    console.error('\nSubject-ID check FAILED:');
    errors.slice(0, 50).forEach((e) => console.error('  - ' + e));
    if (errors.length > 50) console.error(`  ... and ${errors.length - 50} more`);
    return 1;
  }
  if (skipped) {
    const msg = `History check skipped: ${skipped}. Fetch the base branch (for example actions/checkout fetch-depth: 0) or pass --base.`;
    if (strict) {
      console.error('\n' + msg + '\n--strict is set, so this is a failure.');
      return 2;
    }
    console.warn('\nWARNING: ' + msg);
  }
  console.log('Subject-ID check passed.');
  return 0;
}

module.exports = { checkConsistency, checkAgainstBase, parseCsv };

if (require.main === module) process.exit(main(process.argv.slice(2)));
