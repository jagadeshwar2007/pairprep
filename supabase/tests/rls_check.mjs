/*
 * Behavioural check of the Supabase migrations on a throwaway in-memory PostgreSQL (PGlite). It applies every
 * migration, emulates Supabase's roles, auth.uid() and default grants, then exercises the row level security
 * policies, column grants and workflow functions as different users.
 *
 *   npm install --no-save @electric-sql/pglite     (not a project dependency; --no-save keeps package.json clean)
 *   node supabase/tests/rls_check.mjs
 *
 * It never connects to a real Supabase project. Exit code 1 if any check fails.
 *
 * Limits: PGlite is real PostgreSQL, but this does not emulate PostgREST/JWT handling or Supabase's auth schema
 * beyond auth.users and auth.uid(). Treat it as a strong regression test, not a replacement for trying the flows on
 * a staging project after the migrations are applied.
 */
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const MIG = fileURLToPath(new URL('../migrations/', import.meta.url));
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + ' ' + extra); } };

// Emulate the Supabase pieces the migrations rely on, including its broad default grants.
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`);

for (const f of fs.readdirSync(MIG).filter((x) => x.endsWith('.sql')).sort()) {
  try { await db.exec(fs.readFileSync(MIG + f, 'utf8')); console.log('applied ' + f); }
  catch (e) { console.log('MIGRATION FAILED ' + f + ': ' + e.message); process.exit(1); }
}
// second run of the idempotent parts must also succeed
try { await db.exec(fs.readFileSync(MIG + '20261022000002_catalog_seed.sql', 'utf8')); ok('seed re-run is idempotent', true); } catch (e) { ok('seed re-run is idempotent', false, e.message); }

const as = async (uid, sql, params = []) => {
  await db.exec(uid ? `set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);` : `set role anon; select set_config('request.jwt.claim.sub', '', false);`);
  try { return { rows: (await db.query(sql, params)).rows }; }
  catch (e) { return { error: e.message }; }
  finally { await db.exec('reset role;'); }
};
const su = async (sql, params = []) => (await db.query(sql, params)).rows;
const denied = (r) => !!r.error;

const count = async (t) => (await su(`select count(*)::int n from public.${t}`))[0].n;
ok('10 branches seeded', (await count('branches')) === 10);
ok('446 subjects seeded', (await count('subjects')) === 446);

const mk = async (n) => (await su(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [n + '@x.test', JSON.stringify({ full_name: n })]))[0].id;
const A = await mk('alice'), B = await mk('bob'), C = await mk('carol'), D = await mk('dave'), E = await mk('erin');
ok('profiles auto-created as student', (await su(`select count(*)::int n from public.profiles where role='student'`))[0].n === 5);
await su(`update public.profiles set role='admin' where id in ($1,$2)`, [C, D]);

const cseS3 = (await su(`select id from public.subjects where branch_id='cse' and semester=3 order by ord limit 2`));
const cseS4 = (await su(`select id from public.subjects where branch_id='cse' and semester=4 limit 1`))[0].id;
const meS3 = (await su(`select id from public.subjects where branch_id='me' and semester=3 limit 1`))[0].id;
const SUBJ = cseS3[0].id, SUBJ2 = cseS3[1].id;

const sub = (uid, over = {}) => as(uid, `insert into public.resource_submissions (submitter_id, branch_id, semester, subject_id, title, category, source_url) values ($1,'cse',3,$2,'Graph theory notes','notes','https://example.com/a') returning id, status`, [over.submitter ?? uid, over.subject ?? SUBJ]);

console.log('-- anonymous');
ok('anon sees no resources yet', (await as(null, `select id from public.resources`)).rows?.length === 0);
ok('anon cannot read submissions', denied(await as(null, `select * from public.resource_submissions`)));
ok('anon cannot read profiles', denied(await as(null, `select * from public.profiles`)));
ok('anon cannot insert submission', denied(await as(null, `insert into public.resource_submissions (submitter_id, branch_id, semester, title, custom_subject, category, source_url) values ('${A}','cse',3,'Some title','Other','notes','https://example.com/a')`)));
ok('anon can read catalog', (await as(null, `select count(*)::int n from public.subjects`)).rows?.[0].n === 446);
ok('anon cannot write catalog', denied(await as(null, `update public.subjects set title='x'`)));

console.log('-- contributors');
const s1 = await sub(A);
ok('signed-in user can submit', s1.rows?.[0]?.status === 'submitted', s1.error);
const S1 = s1.rows?.[0]?.id;
ok('cannot submit as someone else', denied(await sub(A, { submitter: E })));
ok('cannot choose a status on insert', denied(await as(A, `insert into public.resource_submissions (submitter_id, branch_id, semester, subject_id, title, category, source_url, status) values ('${A}','cse',3,'${SUBJ}','Graph theory notes','notes','https://example.com/a','published') returning id`)));
ok('cannot submit with a subject from another branch/semester', denied(await sub(A, { subject: meS3 })) && denied(await sub(A, { subject: cseS4 })));
ok('cannot submit http or malformed links', denied(await as(A, `insert into public.resource_submissions (submitter_id, branch_id, semester, custom_subject, title, category, source_url) values ('${A}','cse',3,'Other','Some title','notes','http://example.com/a')`)));
ok('cannot update own status', denied(await as(A, `update public.resource_submissions set status='published' where id='${S1}'`)));
ok('cannot update auto_check_status', denied(await as(A, `update public.resource_submissions set auto_check_status='passed' where id='${S1}'`)));
ok('can edit own title while editable', (await as(A, `update public.resource_submissions set title='Graph theory notes v2' where id='${S1}' returning id`)).rows?.length === 1);
ok('cannot make self admin', denied(await as(A, `update public.profiles set role='admin' where id='${A}'`)));
ok('can rename self', (await as(A, `update public.profiles set display_name='Alice K' where id='${A}' returning id`)).rows?.length === 1);
ok('cannot publish via insert into resources', denied(await as(A, `insert into public.resources (subject_id,title,category,source_url,published_by) values ('${SUBJ}','Stolen title','notes','https://example.com/a','${A}')`)));
ok('cannot call publish_submission', denied(await as(A, `select public.publish_submission('${S1}')`)));
ok('cannot grant reviewer access', denied(await as(A, `select public.grant_reviewer_permission('${A}','cse',null)`)));
ok('other users cannot see the submission', (await as(E, `select id from public.resource_submissions`)).rows?.length === 0);
ok('profiles: users see only themselves', (await as(A, `select id from public.profiles`)).rows?.length === 1);
ok('profiles: admin sees everyone', (await as(C, `select id from public.profiles`)).rows?.length === 5);
ok('submitter got a notification', (await as(A, `select id from public.notifications`)).rows?.length === 1);
ok('other users do not see it', (await as(E, `select id from public.notifications`)).rows?.length === 0);
ok('cannot forge notifications', denied(await as(A, `insert into public.notifications (user_id, kind, title) values ('${A}','submission_published','x')`)));
ok('can mark own notification read', (await as(A, `update public.notifications set read_at=now() returning id`)).rows?.length === 1);

console.log('-- reviewers');
ok('reviewer without permission sees nothing', (await as(B, `select id from public.resource_submissions`)).rows?.length === 0);
ok('reviewer without permission cannot review', denied(await as(B, `select public.submit_review('${S1}','comment','looks ok')`)));
ok('non-admin cannot grant reviewer permission', denied(await as(B, `select public.grant_reviewer_permission('${B}','cse',null)`)));
ok('admin cannot self-grant', denied(await as(C, `select public.grant_reviewer_permission('${C}','cse',null)`)));
ok('scope must be exactly one of branch/subject', denied(await as(C, `select public.grant_reviewer_permission('${B}','cse','${SUBJ}')`)) && denied(await as(C, `select public.grant_reviewer_permission('${B}',null,null)`)));
const g = await as(C, `select public.grant_reviewer_permission('${B}','cse',null) id`);
ok('admin grants branch-scoped permission', !!g.rows?.[0]?.id, g.error);
const PERM = g.rows?.[0]?.id;
ok('duplicate active grant refused', denied(await as(C, `select public.grant_reviewer_permission('${B}','cse',null)`)));
ok('reviewer sees own grants only', (await as(B, `select id from public.reviewer_permissions`)).rows?.length === 1);
ok('other student cannot see grants', (await as(E, `select id from public.reviewer_permissions`)).rows?.length === 0);
ok('reviewer sees in-scope submission', (await as(B, `select id from public.resource_submissions`)).rows?.length === 1);
ok('review needs a comment for non-approvals', denied(await as(B, `select public.submit_review('${S1}','comment','')`)));
ok('reviewer comments', !(await as(B, `select public.submit_review('${S1}','comment','please add sources')`)).error);
ok('status moved to in_review', (await su(`select status from public.resource_submissions where id='${S1}'`))[0].status === 'in_review');
ok('submitter sees the review', (await as(A, `select id from public.resource_reviews`)).rows?.length === 1);
ok('stranger does not see the review', (await as(E, `select id from public.resource_reviews`)).rows?.length === 0);
ok('reviewers cannot write reviews directly', denied(await as(B, `insert into public.resource_reviews (submission_id, reviewer_id, decision, comment) values ('${S1}','${B}','recommend_approval','')`)));
ok('reviewer cannot publish', denied(await as(B, `select public.publish_submission('${S1}')`)));
ok('cannot publish before recommendation', denied(await as(C, `select public.publish_submission('${S1}')`)));
ok('submitter cannot edit while in_review', (await as(A, `update public.resource_submissions set title='Sneaky edit title' where id='${S1}' returning id`)).rows?.length === 0);

console.log('-- reviewers cannot approve their own work');
const sB = await sub(B); const SB = sB.rows?.[0]?.id;
ok('reviewer can submit own work', !!SB, sB.error);
ok('reviewer cannot review own submission', denied(await as(B, `select public.submit_review('${SB}','recommend_approval','')`)));

console.log('-- recommendation, final approval, separation of duties');
ok('reviewer recommends approval', !(await as(B, `select public.submit_review('${S1}','recommend_approval','')`)).error);
ok('status is recommended', (await su(`select status from public.resource_submissions where id='${S1}'`))[0].status === 'recommended');
await su(`update public.resource_submissions set auto_check_status='flagged' where id='${S1}'`); // service-side automated check
ok('flagged by automated checks blocks publication', denied(await as(C, `select public.publish_submission('${S1}')`)));
await su(`update public.resource_submissions set auto_check_status='passed' where id='${S1}'`);
ok('a passed automated check alone publishes nothing', (await count('resources')) === 0);
const pub = await as(C, `select public.publish_submission('${S1}') id`);
ok('admin publishes after recommendation', !!pub.rows?.[0]?.id, pub.error);
const R1 = pub.rows?.[0]?.id;
ok('published twice is refused', denied(await as(C, `select public.publish_submission('${S1}')`)));
ok('anon can now read the resource (public columns)', (await as(null, `select id,title,source_url from public.resources`)).rows?.length === 1);
ok('anon cannot select *', denied(await as(null, `select * from public.resources`)));
ok('anon cannot read published_by', denied(await as(null, `select published_by from public.resources`)));
ok('contributor name is not taken from the profile', (await su(`select contributor_name from public.resources`))[0].contributor_name === null);
ok('submitter notified of publication', (await as(A, `select id from public.notifications where kind='submission_published'`)).rows?.length === 1);

const sC = await sub(C); const SC = sC.rows?.[0]?.id;
await as(B, `select public.submit_review('${SC}','recommend_approval','')`);
ok('admin cannot approve their own submission', denied(await as(C, `select public.publish_submission('${SC}')`)));
ok('another admin can', !(await as(D, `select public.publish_submission('${SC}')`)).error);
const sD = await sub(A, {}); const SD = sD.rows?.[0]?.id;
await su(`insert into public.resource_reviews (submission_id, reviewer_id, decision, comment) values ('${SD}','${D}','recommend_approval','')`);
await su(`update public.resource_submissions set status='recommended' where id='${SD}'`);
ok('recommendation by the approving admin does not count', denied(await as(D, `select public.publish_submission('${SD}')`)));
ok('admin can reject; others cannot', denied(await as(B, `select public.reject_submission('${SD}','no')`)) && !(await as(D, `select public.reject_submission('${SD}','duplicate')`)).error);
ok('rejection recorded', (await su(`select status, decided_by from public.resource_submissions where id='${SD}'`))[0].decided_by === D);

console.log('-- scope, revocation');
const sE = await as(A, `insert into public.resource_submissions (submitter_id, branch_id, semester, subject_id, title, category, source_url) values ('${A}','cse',3,'${SUBJ2}','Second subject notes','notes','https://example.com/b') returning id`);
const SE = sE.rows?.[0]?.id;
const gSub = await as(C, `select public.grant_reviewer_permission('${E}',null,'${SUBJ}') id`);
ok('subject-scoped grant', !!gSub.rows?.[0]?.id, gSub.error);
ok('subject-scoped reviewer cannot see other subjects', (await as(E, `select id from public.resource_submissions where id='${SE}'`)).rows?.length === 0);
ok('subject-scoped reviewer cannot review other subjects', denied(await as(E, `select public.submit_review('${SE}','comment','hi')`)));
ok('non-admin cannot revoke', denied(await as(B, `select public.revoke_reviewer_permission('${PERM}')`)));
ok('admin revokes', !(await as(C, `select public.revoke_reviewer_permission('${PERM}')`)).error);
ok('revoked reviewer loses access', (await as(B, `select id from public.resource_submissions where id='${SE}'`)).rows?.length === 0 && denied(await as(B, `select public.submit_review('${SE}','comment','hi')`)));
ok('revoked row kept for audit', (await su(`select revoked_at from public.reviewer_permissions where id='${PERM}'`))[0].revoked_at !== null);
ok('revoking twice fails', denied(await as(C, `select public.revoke_reviewer_permission('${PERM}')`)));

console.log('-- free-text subjects');
const sF = await as(E, `insert into public.resource_submissions (submitter_id, branch_id, semester, custom_subject, title, category, source_url) values ('${E}','cse',3,'XYZ101 Topics','Custom subject notes','notes','https://example.com/c') returning id`);
const SF = sF.rows?.[0]?.id;
await as(D, `select public.grant_reviewer_permission('${B}','cse',null)`);
await as(B, `select public.submit_review('${SF}','recommend_approval','')`);
ok('cannot publish without a catalog subject', denied(await as(C, `select public.publish_submission('${SF}')`)));
ok('assigning a subject outside its branch/semester fails', denied(await as(C, `select public.assign_submission_subject('${SF}','${meS3}')`)));
ok('admin assigns a catalog subject', !(await as(C, `select public.assign_submission_subject('${SF}','${SUBJ}')`)).error);
ok('then publishes', !(await as(C, `select public.publish_submission('${SF}')`)).error);

console.log('-- reports');
ok('anon cannot report', denied(await as(null, `insert into public.reports (resource_id, reporter_id, reason) values ('${R1}','${E}','broken_link')`)));
ok('signed-in user reports', !(await as(E, `insert into public.reports (resource_id, reporter_id, reason) values ('${R1}','${E}','broken_link')`)).error);
ok('cannot report as someone else', denied(await as(E, `insert into public.reports (resource_id, reporter_id, reason) values ('${R1}','${A}','other')`)));
ok('one open report per user per resource', denied(await as(E, `insert into public.reports (resource_id, reporter_id, reason) values ('${R1}','${E}','other')`)));
ok('reporter sees own; others do not', (await as(E, `select id from public.reports`)).rows?.length === 1 && (await as(A, `select id from public.reports`)).rows?.length === 0);
ok('admin sees all reports', (await as(C, `select id from public.reports`)).rows?.length === 1);
const RP = (await su(`select id from public.reports`))[0].id;
ok('reporter cannot close their report', denied(await as(E, `select public.resolve_report('${RP}','dismissed','')`)) && denied(await as(E, `update public.reports set status='resolved' where id='${RP}'`)));
ok('admin resolves', !(await as(C, `select public.resolve_report('${RP}','resolved','link fixed')`)).error);
ok('admin takes a resource down; anon stops seeing it', !(await as(C, `select public.set_resource_status('${R1}','taken_down')`)).error && (await as(null, `select id from public.resources where id='${R1}'`)).rows?.length === 0);
ok('non-admin cannot change resource status', denied(await as(A, `select public.set_resource_status('${R1}','published')`)));
ok('cannot report a taken-down resource', denied(await as(A, `insert into public.reports (resource_id, reporter_id, reason) values ('${R1}','${A}','other')`)));

console.log('-- submitter flow');
const sG = await as(A, `insert into public.resource_submissions (submitter_id, branch_id, semester, subject_id, title, category, source_url) values ('${A}','cse',3,'${SUBJ}','Needs more work','notes','https://example.com/g') returning id`);
const SG = sG.rows?.[0]?.id;
await as(B, `select public.submit_review('${SG}','request_changes','add the missing diagrams')`);
ok('changes requested', (await su(`select status from public.resource_submissions where id='${SG}'`))[0].status === 'changes_requested');
ok('submitter can edit again', (await as(A, `update public.resource_submissions set description='added diagrams' where id='${SG}' returning id`)).rows?.length === 1);
ok('others cannot resubmit it', denied(await as(E, `select public.resubmit_submission('${SG}')`)));
ok('submitter resubmits', !(await as(A, `select public.resubmit_submission('${SG}')`)).error);
ok('submitter withdraws', !(await as(A, `select public.withdraw_submission('${SG}')`)).error);
ok('withdrawn cannot be reviewed', denied(await as(B, `select public.submit_review('${SG}','comment','x')`)));
ok('rate limit eventually applies', await (async () => { let hit = false; for (let i = 0; i < 12 && !hit; i++) { const r = await as(A, `insert into public.resource_submissions (submitter_id, branch_id, semester, custom_subject, title, category, source_url) values ('${A}','cse',3,'Other','Bulk submission ${i}','notes','https://example.com/z')`); hit = !!r.error; } return hit; })());

console.log('-- the server-side secret key (service_role) cannot publish either');
{
  const asService = async (sql) => {
    await db.exec(`set role service_role; select set_config('request.jwt.claim.sub', '', false);`);
    try { return { rows: (await db.query(sql)).rows }; } catch (e) { return { error: e.message }; } finally { await db.exec('reset role;'); }
  };
  const pending = (await su(`select id from public.resource_submissions where status = 'in_review' or status = 'submitted' limit 1`))[0]?.id;
  ok('service_role cannot insert into resources', denied(await asService(`insert into public.resources (subject_id,title,category,source_url,published_by) values ('${SUBJ}','Bypass attempt','notes','https://example.com/x','${C}')`)));
  ok('service_role cannot change a submission status', denied(await asService(`update public.resource_submissions set status='published' where id='${pending}'`)));
  ok('service_role cannot write reviews or reviewer permissions', denied(await asService(`insert into public.resource_reviews (submission_id, reviewer_id, decision) values ('${pending}','${B}','recommend_approval')`)) && denied(await asService(`insert into public.reviewer_permissions (reviewer_id, branch_id, granted_by) values ('${B}','ece','${C}')`)));
  ok('service_role cannot take a resource down or delete it', denied(await asService(`update public.resources set status='taken_down'`)) && denied(await asService(`delete from public.resources`)));
  ok('service_role can record an automated check result', !(await asService(`update public.resource_submissions set auto_check_status='passed', auto_check_notes='link ok' where id='${pending}'`)).error);
  ok('service_role cannot call publish_submission (auth.uid() is null)', denied(await asService(`select public.publish_submission('${pending}')`)));
}

console.log('-- preflight refuses a database that already holds other objects');
{
  const other = new PGlite();
  await other.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create table public.profiles (id int primary key, handle text);
    insert into public.profiles values (1, 'kept');
    create function public.is_admin() returns boolean language sql as $$ select true $$;
  `);
  let msg = '';
  try { await other.exec(fs.readFileSync(MIG + '20261022000001_core_schema.sql', 'utf8')); } catch (e) { msg = e.message; }
  ok('schema migration aborts on a foreign profiles table / is_admin()', /PairPrep migration refused/.test(msg) && /table public\.profiles/.test(msg) && /function public\.is_admin/.test(msg), msg.slice(0, 200));
  const kept = (await other.query(`select handle from public.profiles`)).rows;
  const rls = (await other.query(`select relrowsecurity from pg_class where oid = 'public.profiles'::regclass`)).rows[0].relrowsecurity;
  const fnsrc = (await other.query(`select prosrc from pg_proc where proname='is_admin'`)).rows[0].prosrc;
  const created = (await other.query(`select count(*)::int n from pg_class where relnamespace='public'::regnamespace and relname in ('branches','subjects','resources')`)).rows[0].n;
  ok('foreign data, RLS setting and function left untouched', kept.length === 1 && kept[0].handle === 'kept' && rls === false && /select true/.test(fnsrc) && created === 0);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
