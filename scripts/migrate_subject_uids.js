/**
 * ONE-TIME migration: adds `subject_uid` and `legacy_id` columns to the subject CSV and writes
 * data/subject-id-aliases.json.
 *
 * The uids are SEEDED here from the legacy id, written into the CSV, and from then on treated as plain data.
 * The application and the generator never derive them again. The script refuses to run once the CSV
 * already has a `subject_uid` column.
 *
 * `legacyId` and `seedUid` are exported so the immutability check can recompute legacy ids for the
 * pre-migration CSV; importing this file has no side effects.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Papa = require('papaparse');

const csvPath = path.join(__dirname, '..', 'data', 'mnnit_btech_subjects.csv');
const aliasPath = path.join(__dirname, '..', 'data', 'subject-id-aliases.json');

const BRANCH_ID = {
  'Computer Science & Engineering': 'cse',
  'Electronics & Communication Engineering': 'ece',
  'Electrical Engineering': 'ee',
  'Mechanical Engineering': 'me',
  'Civil Engineering': 'ce',
  'Chemical Engineering': 'che',
  'Production & Industrial Engineering': 'pie',
  Biotechnology: 'biotech',
  'Engineering & Computational Mechanics': 'ecm',
  'Materials Engineering': 'materials',
};
const slugify = (t) => t.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/[-\s]+/g, '-');

/** The pre-migration id formula, frozen here as the definition of "legacy id". */
function legacyId(row) {
  const branchId = BRANCH_ID[row.branch.trim()];
  if (!branchId) throw new Error('Unknown branch: ' + row.branch);
  const code = (row.course_code || '').trim();
  const title = (row.title || '').trim();
  return `${branchId}-sem${parseInt(row.semester, 10)}-ord${parseInt(row.order, 10)}-${slugify(code || title)}`;
}

const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
/** "sub_" + 10 base32 chars of sha256("pairprep-subject:" + legacyId). Used for seeding only. */
function seedUid(legacy) {
  const h = crypto.createHash('sha256').update('pairprep-subject:' + legacy).digest();
  let bits = '';
  for (const b of h.subarray(0, 7)) bits += b.toString(2).padStart(8, '0');
  let s = '';
  for (let i = 0; i < 50; i += 5) s += B32[parseInt(bits.slice(i, i + 5), 2)];
  return 'sub_' + s;
}

function migrate() {
  const original = fs.readFileSync(csvPath, 'utf8');
  const parsed = Papa.parse(original, { header: true, skipEmptyLines: true });
  if (parsed.meta.fields.includes('subject_uid')) {
    throw new Error('CSV already contains subject_uid; refusing to re-seed.');
  }

  // Guard: the CSV must round-trip byte-for-byte through parse/unparse, otherwise the diff would reformat existing rows.
  const roundTrip = Papa.unparse({ fields: parsed.meta.fields, data: parsed.data }, { newline: '\r\n' }) + '\r\n';
  if (roundTrip !== original) throw new Error('CSV does not round-trip; migration would reformat existing rows.');

  const seen = new Set();
  const aliases = {};
  const rows = parsed.data.map((row) => {
    const legacy = legacyId(row);
    const uid = seedUid(legacy);
    if (aliases[legacy]) throw new Error('Duplicate legacy id: ' + legacy);
    if (seen.has(uid)) throw new Error('uid collision: ' + uid);
    seen.add(uid);
    aliases[legacy] = uid;
    return { ...row, subject_uid: uid, legacy_id: legacy };
  });

  const fields = [...parsed.meta.fields, 'subject_uid', 'legacy_id'];
  fs.writeFileSync(csvPath, Papa.unparse({ fields, data: rows }, { newline: '\r\n' }) + '\r\n');
  fs.writeFileSync(
    aliasPath,
    JSON.stringify(
      {
        schema: 1,
        scheme: 'sub_ + 10 base32 chars, seeded once from sha256("pairprep-subject:" + legacyId), then frozen',
        aliases,
        retired: [],
      },
      null,
      2
    ) + '\n'
  );
  console.log(`Seeded ${rows.length} uids; wrote CSV columns and ${path.basename(aliasPath)}.`);
}

module.exports = { legacyId, seedUid, BRANCH_ID };

if (require.main === module) migrate();
