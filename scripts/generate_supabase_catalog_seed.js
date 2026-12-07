/*
 * Generates supabase/migrations/20261022000002_catalog_seed.sql from the same CSV and the same build()
 * that produce src/data/mnnitSubjectsData.ts, so the database catalog cannot drift from the app.
 *
 *   node scripts/generate_supabase_catalog_seed.js          write the file
 *   node scripts/generate_supabase_catalog_seed.js --check  exit 1 if the file is out of date
 *
 * Subject ids are copied verbatim from the dataset (subject_uid). Nothing is generated or invented.
 */
const fs = require('fs');
const path = require('path');
const { build } = require('./generate_subjects_data');

const root = path.join(__dirname, '..');
const csvPath = path.join(root, 'data', 'mnnit_btech_subjects.csv');
const outPath = path.join(root, 'supabase', 'migrations', '20261022000002_catalog_seed.sql');

const q = (value) => `'${String(value).replace(/'/g, "''")}'`;
const qOrNull = (value) => (value === '' || value == null ? 'null' : q(value));

function buildSeedSql(csvText) {
  const { subjects, branchesArray } = build(csvText);

  const branchRows = branchesArray.map(
    (b) => `  (${q(b.id)}, ${q(b.code)}, ${q(b.name)}, ${q(b.shortName)}, ${q(b.description)}, array[${b.semesters.join(', ')}]::smallint[])`
  );

  const subjectRows = subjects.map(
    (s) =>
      `  (${q(s.id)}, ${q(s.branchId)}, ${s.semester}, ${s.year}, ${s.order}, ${qOrNull(s.courseCode)}, ${q(s.title)}, ` +
      `${Number(s.L)}, ${Number(s.T)}, ${Number(s.P)}, ${Number(s.credits)}, ${q(s.type)}, ${q(s.note)}, ${q(s.effectiveFrom)}, ${q(s.sourceUrl)})`
  );

  return [
    '-- GENERATED FILE. Do not edit by hand.',
    '-- Source: data/mnnit_btech_subjects.csv via scripts/generate_supabase_catalog_seed.js',
    `-- ${branchesArray.length} branches, ${subjects.length} subjects. Subject ids are the permanent ids from the dataset.`,
    '-- Re-running is safe: rows are matched on id and updated, never re-keyed.',
    '',
    'insert into public.branches (id, code, name, short_name, description, semesters) values',
    branchRows.join(',\n'),
    'on conflict (id) do update set',
    '  code = excluded.code, name = excluded.name, short_name = excluded.short_name,',
    '  description = excluded.description, semesters = excluded.semesters;',
    '',
    'insert into public.subjects (id, branch_id, semester, year, ord, course_code, title,',
    '  lecture_hours, tutorial_hours, practical_hours, credits, subject_type, note, effective_from, source_url) values',
    subjectRows.join(',\n'),
    'on conflict (id) do update set',
    '  branch_id = excluded.branch_id, semester = excluded.semester, year = excluded.year, ord = excluded.ord,',
    '  course_code = excluded.course_code, title = excluded.title, lecture_hours = excluded.lecture_hours,',
    '  tutorial_hours = excluded.tutorial_hours, practical_hours = excluded.practical_hours, credits = excluded.credits,',
    '  subject_type = excluded.subject_type, note = excluded.note, effective_from = excluded.effective_from,',
    '  source_url = excluded.source_url;',
    '',
  ].join('\n');
}

module.exports = { buildSeedSql, outPath, csvPath };

if (require.main === module) {
  const sql = buildSeedSql(fs.readFileSync(csvPath, 'utf8'));
  if (process.argv.includes('--check')) {
    const current = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8').replace(/\r\n/g, '\n') : '';
    if (current !== sql) {
      console.error('supabase catalog seed is out of date. Run: node scripts/generate_supabase_catalog_seed.js');
      process.exit(1);
    }
    console.log('supabase catalog seed is up to date.');
  } else {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, sql, 'utf8');
    console.log(`Written to ${outPath}`);
  }
}
