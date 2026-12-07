# PairPrep database (Supabase)

Version-controlled schema, catalog seed and security rules for the PairPrep backend. **Nothing here has been applied to a
remote project by the repository tooling.** Applying it is a deliberate manual step (see below).

## Files

| File | What it does |
|---|---|
| `migrations/20261022000001_core_schema.sql` | Preflight check, then the nine tables, constraints, indexes and `updated_at` triggers |
| `migrations/20261022000002_catalog_seed.sql` | **Generated.** 10 branches and 446 subjects, copied from `data/mnnit_btech_subjects.csv`. Subject ids are the permanent `sub_xxxxxxxxxx` ids, never regenerated |
| `migrations/20261022000003_security.sql` | Privileges, Row Level Security policies, and the privileged workflow functions |
| `tests/rls_check.mjs` | Applies the migrations to a throwaway in-memory PostgreSQL (PGlite) and checks the security rules as different users |

Regenerate the seed after editing the CSV (and `node scripts/generate_subjects_data.js`):

```bash
node scripts/generate_supabase_catalog_seed.js          # write
npm run check:supabase-seed                              # fail if out of date (also asserted by the test suite)
```

## Applying the migrations

Use a **dedicated, empty Supabase project for PairPrep.** The first migration starts with a preflight that aborts, changing
nothing, if any table, function or auth trigger it would create already exists (for example `profiles`, `notifications`,
`is_admin`, `handle_new_user`). It also never uses `CREATE OR REPLACE`, `DROP`, schema-wide revokes or changes to default
privileges, so it cannot alter another application's objects. Do not apply it to a project that already hosts something else.

Either run the three files in order in the Supabase SQL editor, or with the CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

Then confirm in the dashboard: Table editor shows nine tables with RLS enabled, and `select count(*) from public.subjects` is 446.

### Creating the first administrator (one time, by the project owner)

There is intentionally **no endpoint, page or function** that makes someone an administrator, because anything reachable from
the app could be abused. After the person has signed up once, the project owner runs this in the Supabase SQL editor
(which runs as the database owner):

```sql
update public.profiles set role = 'admin' where id = '<that user''s uuid from Authentication > Users>';
```

Users (including through the API) cannot change `role`: the column is not writable by `authenticated`, and a trigger rejects
the change as a second layer. Reviewers are never a role. An administrator grants them scoped access with
`public.grant_reviewer_permission(...)`.

### Dashboard settings still to do

- **Authentication > URL configuration:** set the site URL and redirect URLs for local and production.
- **Authentication > Sign in / Providers:** email is enabled with confirmation required. Decide whether to restrict sign-up to
  `@mnnit.ac.in` addresses; that needs an auth hook or a database check and is not implemented yet.
- **Authentication > Attack protection:** enable leaked-password protection and review rate limits.
- **Project settings > API:** keep the secret/service-role key out of this repository and out of any `NEXT_PUBLIC_*` variable.
  The application does not need it.

## Environment variables (names only)

| Name | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser and server | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser and server | Publishable key. Public by design; every request is still limited by RLS |

`src/lib/supabase/config.ts` validates both and refuses anything that looks like a secret key. No other variable is read.

## Authorization model

Roles: `student` (default for every sign-up) and `admin` in `profiles.role`. Reviewer access is a row in
`reviewer_permissions` created by an administrator, scoped to exactly one branch **or** one subject, and can be revoked
(the row is kept for audit).

Security is enforced in the database, in three layers: column-level privileges (what each API role may write at all), RLS
policies (which rows), and `SECURITY DEFINER` workflow functions that check the caller with `auth.uid()` themselves. The
Next.js code never decides who is allowed to do something; it only reports what the database allows.

### What each requirement maps to

| Requirement | Enforced by |
|---|---|
| Anyone may read published resources | Policy `resources_public_read_published` (`status = 'published'`), column grant listing only public columns |
| Only signed-in users submit | `resource_submissions` INSERT granted to `authenticated` only; policy `submissions_insert_own` |
| Contributors cannot publish | Insert policy forces `status = 'submitted'`; `status` is not a writable column; only `publish_submission()` inserts into `resources` |
| Reviewers see only assigned work | `reviewer_covers_submission()` (active, un-revoked grant for the submission's branch or subject) in the submissions SELECT policy and in `submit_review()` |
| Reviewers cannot approve their own submission | `reviewer_covers_submission()` excludes `submitter_id = auth.uid()`; `submit_review()` refuses it explicitly; a review can only *recommend* |
| Automated checks cannot publish | `auto_check_status` is not writable by API roles and nothing reads `passed` as approval. `publish_submission()` requires a reviewer recommendation and an administrator, and `flagged` blocks it |
| Only administrators grant or revoke reviewers | `grant_reviewer_permission()` / `revoke_reviewer_permission()` check `is_admin()`; no write grants on `reviewer_permissions` |
| Only administrators give final approval | `publish_submission()` checks `is_admin()`. An administrator also cannot approve their own submission, and needs a recommendation from a *different* user |
| No self-promotion | `profiles` column grant is `display_name` only, plus a trigger that rejects role/id changes from `anon`/`authenticated` |
| Private submissions and moderation data | No `anon` access to any of those tables; reviews, reports and notifications are visible only to the people involved and to administrators |

### Things RLS alone cannot do (and how they are covered)

- **State transitions** (submitted, in review, recommended, published...) are not row-level permissions. They live in the
  workflow functions, which take a row lock, check the caller and the current state, and write the new state, the review
  and the notification in one transaction.
- **Automated checks** (virus scan, link checker, duplicate detection) are advisory and, if built, run on the server with the
  *secret* key, which this repository does not contain. The database takes publishing power away from that key: it has no
  INSERT/UPDATE/DELETE on `resources`, `reviewer_permissions` or `resource_reviews`, and on `resource_submissions` it may update
  only `auto_check_status` and `auto_check_notes`. It also cannot call `publish_submission()` (`auth.uid()` is null, so
  `is_admin()` is false). A `flagged` result blocks publication; a `passed` result approves nothing.
- **Rate limiting** per user (10 submissions per rolling day) is a trigger. Per-IP limits and abuse protection belong at the
  Supabase Auth / edge layer.
- **UI gating** (hiding the admin screen) is a convenience in `src/lib/supabase/auth.ts`. It is not the security boundary.

### Known limits

- `select *` on `resources` is refused for `anon` and `authenticated` by design (private columns). Name the columns, as
  `src/lib/supabase/resources.ts` does.
- Reviewers see the submitter's user id (not their profile). Publication copies only the optional `contributor_name` the
  submitter typed, never the profile name.
- Email notifications are not sent; `notifications` rows are created for in-app display.
- The hand-written types in `src/lib/supabase/types.ts` cover only the tables the app uses. Replace them with generated types
  (`supabase gen types typescript`) once the migrations are applied.

## Verifying

```bash
npm test                                   # includes static review of the SQL and the seed-drift check
npm install --no-save @electric-sql/pglite # one time, not saved to package.json
node supabase/tests/rls_check.mjs          # runs the migrations and ~100 permission checks on in-memory PostgreSQL
```

After applying to a real project, also try the flows once on staging: sign up two users, submit as one, grant the other a
branch scope as an administrator, recommend, publish, and confirm an anonymous request only sees the published row.
