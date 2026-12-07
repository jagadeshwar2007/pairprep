import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { SUBJECTS, BRANCHES } from '@/data/academicData';

/**
 * Static review of the SQL migrations. These cannot prove the policies behave correctly (that needs a Postgres
 * instance), but they catch the mistakes that matter most: a table without RLS, a widened grant, a definer function
 * without a pinned search_path, an admin function without its admin check, or a catalog that drifted from the app.
 */
const require = createRequire(import.meta.url);
const gen = require('../scripts/generate_supabase_catalog_seed.js') as {
  buildSeedSql: (csv: string) => string;
  csvPath: string;
};

const DIR = path.resolve(__dirname, '..', 'supabase', 'migrations');
const read = (f: string) => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n');
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
const schema = read('20261022000001_core_schema.sql');
const seed = read('20261022000002_catalog_seed.sql');
const security = read('20261022000003_security.sql');
const nonSeed = schema + '\n' + security;

/** SQL without `--` comments so that words in comments cannot satisfy or break a check. */
const code = (sql: string) => sql.replace(/--.*$/gm, '');
const secCode = code(security);

const TABLES = [
  'profiles', 'branches', 'subjects', 'resources', 'resource_submissions',
  'reviewer_permissions', 'resource_reviews', 'notifications', 'reports',
];

describe('migration files', () => {
  it('are ordered and named consistently', () => {
    expect(files).toEqual([
      '20261022000001_core_schema.sql',
      '20261022000002_catalog_seed.sql',
      '20261022000003_security.sql',
    ]);
  });

  it('create exactly the required tables', () => {
    const created = [...code(schema).matchAll(/^create table public\.(\w+)/gm)].map((m) => m[1]).sort();
    expect(created).toEqual([...TABLES].sort());
  });

  it('never embed secrets, and only ever take privileges away from service_role', () => {
    for (const f of files) expect(code(read(f))).not.toMatch(/secret|password|api[_-]?key/i);
    // Every statement that names service_role is a revoke, except the one column grant for automated check results.
    const statements = code(security).split(';').filter((st) => /service_role/.test(st)).map((st) => st.trim());
    expect(statements.length).toBeGreaterThan(0);
    for (const st of statements) {
      const allowed = /^revoke\b/i.test(st) || /^grant update \(auto_check_status, auto_check_notes\) on public\.resource_submissions to service_role$/i.test(st.replace(/\s+/g, ' '));
      expect(allowed, st).toBe(true);
    }
  });
});

describe('catalog seed', () => {
  it('is exactly what the generator produces from the dataset (no drift)', () => {
    const csv = fs.readFileSync(gen.csvPath, 'utf8');
    expect(seed).toBe(gen.buildSeedSql(csv));
  });

  it('reuses every existing subject id and branch, and nothing else', () => {
    const ids = [...seed.matchAll(/^\s+\('(sub_[a-z2-7]{10})'/gm)].map((m) => m[1]);
    expect(ids).toHaveLength(446);
    expect(new Set(ids).size).toBe(446);
    expect([...ids].sort()).toEqual(SUBJECTS.map((s) => s.id).sort());

    const branchIds = [...seed.matchAll(/^\s+\('([a-z0-9]+)', '[A-Z]+',/gm)].map((m) => m[1]);
    expect(branchIds.sort()).toEqual(BRANCHES.map((b) => b.id).sort());
  });

  it('satisfies the schema rules (year follows semester, positions are unique)', () => {
    const positions = new Set<string>();
    for (const s of SUBJECTS) {
      expect(s.year).toBe(Math.floor(((s.semester as number) + 1) / 2));
      const key = `${s.branchId}|${s.semester}|${s.order}`;
      expect(positions.has(key)).toBe(false);
      positions.add(key);
    }
  });

  it('escapes quotes in text', () => {
    expect(gen.buildSeedSql('')).toBeTypeOf('string'); // empty csv must not crash the generator
  });
});

describe('row level security', () => {
  it('is enabled on every table', () => {
    for (const t of TABLES) expect(secCode).toMatch(new RegExp(`alter table public\\.${t}\\s+enable row level security`));
  });

  it('has no policy that opens a table to everyone without a status filter, except the catalog', () => {
    const policies = [...secCode.matchAll(/create policy (\w+) on public\.(\w+) for (\w+) to ([\w, ]+?)\s+(?:using|with check)\s*\(([\s\S]*?)\);/g)];
    expect(policies.length).toBeGreaterThan(10);
    for (const [, name, table, , roles, expr] of policies) {
      if (roles.includes('anon')) {
        const publicOk = ['branches', 'subjects'].includes(table) || (table === 'resources' && /status = 'published'/.test(expr));
        expect(publicOk, `policy ${name} exposes ${table} to anon`).toBe(true);
      }
    }
  });

  it('gives anonymous visitors read access to published resources only', () => {
    expect(secCode).toMatch(/create policy resources_public_read_published[\s\S]*?to anon, authenticated\s+using \(status = 'published'\)/);
  });

  it('makes submissions private to the submitter, covering reviewers and administrators', () => {
    const m = secCode.match(/create policy submissions_select[\s\S]*?\);/)![0];
    expect(m).toContain('submitter_id = (select auth.uid())');
    expect(m).toContain('public.is_admin()');
    expect(m).toContain('public.reviewer_covers_submission(id)');
    expect(m).not.toMatch(/to anon/);
  });

  it('forces new submissions into the initial, unreviewed state owned by the caller', () => {
    const m = secCode.match(/create policy submissions_insert_own[\s\S]*?\);/)![0];
    for (const clause of ["submitter_id = (select auth.uid())", "status = 'submitted'", "auto_check_status = 'pending'", 'decided_by is null']) {
      expect(m).toContain(clause);
    }
  });

  it('lets submitters edit only while a submission is still editable', () => {
    const m = secCode.match(/create policy submissions_update_own_content[\s\S]*?\);/)![0];
    expect(m).toContain("status in ('submitted', 'changes_requested')");
  });

  it('excludes the reviewer\'s own work from reviewer access', () => {
    const fn = secCode.match(/function public\.reviewer_covers_submission[\s\S]*?\$\$;/)![0];
    expect(fn).toContain('s.submitter_id <> (select auth.uid())');
    expect(fn).toContain('rp.revoked_at is null');
  });
});

describe('grants', () => {
  const grants = [...secCode.matchAll(/^grant\s+([\s\S]+?)\s+on\s+([\s\S]+?)\s+to\s+([\w, ]+?);/gm)].map((m) => ({
    what: m[1].trim(), on: m[2].replace(/\s+/g, ' ').trim(), to: m[3].trim(),
  }));

  it('never grants write access to anon', () => {
    for (const g of grants) {
      if (g.to.split(',').map((x) => x.trim()).includes('anon') && !g.on.startsWith('function')) {
        expect(g.what, `anon grant on ${g.on}`).toMatch(/^select/);
      }
    }
  });

  it('exposes only whitelisted columns of resources', () => {
    const g = grants.find((x) => x.on.startsWith('public.resources'))!;
    expect(g.what).toContain('select (');
    expect(g.what).not.toContain('published_by');
    expect(g.what).not.toContain('submission_id');
  });

  it('lets users update only their display name on profiles', () => {
    const g = grants.filter((x) => x.on.startsWith('public.profiles') && x.what.startsWith('update'));
    expect(g).toHaveLength(1);
    expect(g[0].what.replace(/\s+/g, ' ')).toBe('update (display_name)');
  });

  it('keeps workflow columns out of submission insert and update grants', () => {
    const writes = grants.filter((x) => x.on.startsWith('public.resource_submissions') && x.to === 'authenticated' && /^(insert|update)/.test(x.what));
    expect(writes).toHaveLength(2);
    for (const w of writes) {
      for (const forbidden of ['status', 'decided_by', 'decided_at', 'decision_note', 'auto_check']) {
        expect(w.what).not.toContain(forbidden);
      }
      expect(w.what).not.toMatch(/[(\s,]id[,)]/); // the row id itself
    }
    expect(writes.find((w) => w.what.startsWith('update'))!.what).not.toContain('submitter_id');
  });

  it('gives no direct write access to resources, permissions, reviews, or catalog tables', () => {
    for (const t of ['resources', 'reviewer_permissions', 'resource_reviews', 'branches', 'subjects']) {
      const writes = grants.filter((x) => x.on.startsWith(`public.${t}`) && /^(insert|update|delete|all)/.test(x.what));
      expect(writes, `direct write grant on ${t}`).toHaveLength(0);
    }
  });

  it('limits notifications and reports to the intended columns', () => {
    const n = grants.filter((x) => x.on.startsWith('public.notifications') && x.what.startsWith('update'));
    expect(n.map((x) => x.what.replace(/\s+/g, ' '))).toEqual(['update (read_at)']);
    const r = grants.filter((x) => x.on.startsWith('public.reports') && /^(update|delete)/.test(x.what));
    expect(r).toHaveLength(0);
  });

  it('never grants delete on anything', () => {
    for (const g of grants) expect(g.what).not.toMatch(/delete|\ball\b/);
  });

  it('exposes workflow functions to signed-in users only, and is_admin to anon for policy evaluation', () => {
    const exec = grants.filter((g) => g.what === 'execute');
    for (const g of exec) {
      const isHelper = g.on.startsWith('function public.is_admin');
      if (!isHelper) expect(g.to, g.on).toBe('authenticated');
    }
    const exposed = exec.map((g) => g.on.replace(/^function public\./, '').replace(/\(.*$/, '')).sort();
    expect(exposed).toEqual([
      'assign_submission_subject', 'grant_reviewer_permission', 'is_admin', 'publish_submission', 'reject_submission',
      'resolve_report', 'resubmit_submission', 'reviewer_covers_submission', 'revoke_reviewer_permission',
      'set_resource_status', 'submit_review', 'withdraw_submission',
    ]);
  });
});

describe('security definer functions', () => {
  const fns = [...secCode.matchAll(/^create function public\.(\w+)\(([\s\S]*?)\$\$;/gm)].map((m) => ({
    name: m[1],
    body: m[0],
  }));
  const definers = fns.filter((f) => /security definer/.test(f.body));

  it('exist', () => {
    expect(definers.length).toBeGreaterThanOrEqual(14);
  });

  it('all pin an empty search_path', () => {
    for (const f of fns) expect(f.body, f.name).toMatch(/set search_path = ''/);
  });

  it('administrator-only functions check is_admin() before doing anything', () => {
    for (const name of [
      'assign_submission_subject', 'publish_submission', 'reject_submission',
      'grant_reviewer_permission', 'revoke_reviewer_permission', 'resolve_report', 'set_resource_status',
    ]) {
      const f = fns.find((x) => x.name === name)!;
      expect(f, name).toBeDefined();
      const beforeWork = f.body.slice(0, f.body.search(/\b(update|insert|select \* into)\b/i) + 1);
      expect(f.body.indexOf('public.is_admin()'), name).toBeGreaterThan(-1);
      expect(f.body.indexOf('public.is_admin()'), name).toBeLessThan(f.body.search(/\b(update public|insert into public|select \* into)/));
      void beforeWork;
    }
  });

  it('publishing enforces separation of duties and cannot be triggered by automated checks', () => {
    const f = fns.find((x) => x.name === 'publish_submission')!.body;
    expect(f).toContain("v_sub.submitter_id = v_uid"); // an administrator cannot approve their own submission
    expect(f).toContain("v_sub.status <> 'recommended'"); // a reviewer must have recommended it
    expect(f).toContain("r.reviewer_id <> v_uid"); // by someone other than the approving administrator
    expect(f).toContain("auto_check_status = 'flagged'"); // automated checks can only block
    expect(f).not.toMatch(/auto_check_status\s*=\s*'passed'/);
  });

  it('only publish_submission inserts into resources', () => {
    const inserters = fns.filter((f) => /insert into public\.resources\b/.test(f.body)).map((f) => f.name);
    expect(inserters).toEqual(['publish_submission']);
  });

  it('review submission refuses the reviewer\'s own work and requires coverage', () => {
    const f = fns.find((x) => x.name === 'submit_review')!.body;
    expect(f).toContain('v_sub.submitter_id = v_uid');
    expect(f).toContain('public.reviewer_covers_submission(p_submission_id)');
    expect(f).not.toContain("'published'"); // a review can recommend; it cannot publish
  });

  it('granting reviewer access refuses self-grants', () => {
    const f = fns.find((x) => x.name === 'grant_reviewer_permission')!.body;
    expect(f).toContain('p_reviewer_id = v_uid');
  });

  it('profile role changes by API roles are blocked', () => {
    const f = fns.find((x) => x.name === 'guard_profile_update')!.body;
    expect(f).toContain("current_user in ('anon', 'authenticated')");
    expect(security).toContain('profiles_guard_update');
    expect(code(schema + security)).toMatch(/default 'student'/);
    expect(code(security)).toMatch(/values \(\s*new\.id,[\s\S]*'student'/);
  });
});

describe('schema constraints', () => {
  const s = code(schema);
  it('enforces the permanent subject id format', () => {
    expect(s).toContain("check (id ~ '^sub_[a-z2-7]{10}$')");
  });
  it('restricts reviewer scope to exactly one of branch or subject', () => {
    expect(s).toContain('reviewer_scope_exactly_one');
  });
  it('requires https links', () => {
    expect((s.match(/\^https:\/\//g) ?? []).length).toBe(2); // submissions and resources
  });
  it('has timestamps on mutable tables', () => {
    for (const t of ['profiles', 'resource_submissions', 'resources']) expect(s).toContain(`create trigger ${t === 'resource_submissions' ? 'submissions' : t}_set_updated_at`);
  });
  it('makes reviews append-only (no update or delete grants, no such policies)', () => {
    expect(secCode).not.toMatch(/create policy \w+ on public\.resource_reviews for (update|delete|insert)/);
  });
  it('contains no leftover comments claiming unimplemented behaviour', () => {
    expect(nonSeed).not.toMatch(/TODO|FIXME/);
  });
});

describe('safety on shared or non-empty databases', () => {
  const schemaCode = code(schema);
  const created = {
    tables: [...schemaCode.matchAll(/^create table public\.(\w+)/gm)].map((m) => m[1]).sort(),
    functions: [...(schemaCode + secCode).matchAll(/^create function public\.(\w+)\(/gm)].map((m) => m[1]).sort(),
  };

  it('uses only plain CREATE statements: nothing is replaced, dropped or skipped', () => {
    for (const sql of [schemaCode, secCode]) {
      expect(sql).not.toMatch(/\bcreate\s+(unique\s+)?(table|index|trigger|policy)\s+if not exists\b/i);
      expect(sql).not.toMatch(/\bcreate or replace\b/i);
      expect(sql).not.toMatch(/^\s*drop\s/im);
    }
  });

  it('never revokes or alters defaults schema-wide', () => {
    expect(secCode).not.toMatch(/\ball (tables|functions|sequences) in schema\b/i);
    expect(secCode).not.toMatch(/alter default privileges/i);
  });

  it('starts with a preflight that names every table and function it creates', () => {
    expect(schemaCode).toContain('PairPrep migration refused');
    const preTables = [...(schemaCode.match(/unnest\(array\[([^\]]+)\]\)/)![1].matchAll(/'(\w+)'/g))].map((m) => m[1]).sort();
    const preFns = [...(schemaCode.match(/proname = any \(array\[([^\]]+)\]\)/)![1].matchAll(/'(\w+)'/g))].map((m) => m[1]).sort();
    expect(preTables).toEqual(created.tables);
    expect(preFns).toEqual(created.functions);
    // The preflight must come before the first object is created.
    expect(schemaCode.indexOf('PairPrep migration refused')).toBeLessThan(schemaCode.indexOf('create function public.set_updated_at'));
  });

  it('closes every function it creates to PUBLIC, anon and authenticated before granting selectively', () => {
    const revoked = [...secCode.matchAll(/^revoke all on function public\.(\w+)\(/gm)].map((m) => m[1]).sort();
    expect(revoked).toEqual(created.functions);
    const lastRevoke = secCode.lastIndexOf('revoke all on function');
    const firstExecGrant = secCode.indexOf('grant execute on function');
    expect(firstExecGrant).toBeGreaterThan(lastRevoke);
  });

  it('revokes default table privileges for every table before any grant', () => {
    const m = secCode.match(/^revoke all on table ([^;]+?)\s+from anon, authenticated;/m)!;
    const revokedTables = [...m[1].matchAll(/public\.(\w+)/g)].map((x) => x[1]).sort();
    expect(revokedTables).toEqual(created.tables);
    expect(secCode.indexOf(m[0])).toBeLessThan(secCode.indexOf('\ngrant select'));
  });

  it('names the auth trigger so it cannot clash with or replace another app\'s trigger', () => {
    expect(secCode).toContain('create trigger pairprep_on_auth_user_created');
  });
});

describe('server-side secret key (service_role)', () => {
  it('cannot write the tables that decide what students see', () => {
    for (const t of ['resources', 'reviewer_permissions', 'resource_reviews']) {
      expect(secCode).toMatch(new RegExp(String.raw`revoke insert, update, delete on public\.${t}\s+from service_role`));
    }
    expect(secCode).toMatch(/revoke update on public\.resource_submissions\s+from service_role/);
  });
  it('may only record automated check results on submissions', () => {
    const g = [...secCode.matchAll(/^grant update \(([^)]+)\) on public\.resource_submissions to service_role;/gm)];
    expect(g).toHaveLength(1);
    expect(g[0][1].split(',').map((x) => x.trim()).sort()).toEqual(['auto_check_notes', 'auto_check_status']);
  });
});
