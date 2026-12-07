-- PairPrep core schema.
-- Tables only: constraints, indexes and timestamp triggers. Row Level Security, grants and the
-- privileged workflow functions are in 20261022000003_security.sql, and the academic catalog rows
-- are in 20261022000002_catalog_seed.sql (generated from data/mnnit_btech_subjects.csv).
--
-- Written for an EMPTY, dedicated Supabase project. It deliberately uses plain CREATE statements (no IF NOT EXISTS,
-- no CREATE OR REPLACE, no DROP) and starts with a preflight check, so applying it to a database that already holds
-- another application's tables or functions fails immediately instead of altering them.

------------------------------------------------------------------------------------------------
-- Preflight: refuse to run if any object this schema creates already exists.
------------------------------------------------------------------------------------------------
do $preflight$
declare
  v_conflicts text;
begin
  select string_agg(c.conflict_name, ', ' order by c.conflict_name) into v_conflicts
  from (
    select 'table public.' || t as conflict_name
      from unnest(array['profiles', 'branches', 'subjects', 'resources', 'resource_submissions', 'reviewer_permissions', 'resource_reviews', 'notifications', 'reports']) as t
     where to_regclass('public.' || t) is not null
    union all
    select 'function public.' || p.proname as conflict_name
      from pg_catalog.pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname = any (array['set_updated_at', 'is_admin', 'reviewer_covers_submission', 'handle_new_user', 'guard_profile_update', 'validate_submission_subject', 'limit_submission_rate', 'notify_user', 'on_submission_created', 'withdraw_submission', 'resubmit_submission', 'submit_review', 'assign_submission_subject', 'publish_submission', 'reject_submission', 'grant_reviewer_permission', 'revoke_reviewer_permission', 'resolve_report', 'set_resource_status'])
    union all
    select 'trigger ' || tg.tgname || ' on auth.users' as conflict_name
      from pg_catalog.pg_trigger tg
     where tg.tgrelid = 'auth.users'::regclass
       and tg.tgname = 'pairprep_on_auth_user_created'
  ) as c;

  if v_conflicts is not null then
    raise exception 'PairPrep migration refused: these objects already exist in this database: %. Apply the PairPrep migrations only to an empty, dedicated Supabase project.', v_conflicts;
  end if;
end
$preflight$;

------------------------------------------------------------------------------------------------
-- Shared trigger: keep updated_at honest regardless of what the client sends.
------------------------------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

------------------------------------------------------------------------------------------------
-- profiles: one row per auth user. `role` is only ever changed by a database owner (see the
-- security migration). Reviewers are NOT a role: they are rows in reviewer_permissions.
------------------------------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  role         text not null default 'student' check (role in ('student', 'admin')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

------------------------------------------------------------------------------------------------
-- Academic catalog. Ids are the app's own ids: branch ids such as 'cse' and the permanent
-- subject ids 'sub_' + 10 base32 characters. They are never generated here.
------------------------------------------------------------------------------------------------
create table public.branches (
  id          text primary key check (id ~ '^[a-z][a-z0-9]*$'),
  code        text not null unique,
  name        text not null,
  short_name  text not null,
  description text not null default '',
  semesters   smallint[] not null default '{}'
);

create table public.subjects (
  id              text primary key check (id ~ '^sub_[a-z2-7]{10}$'),
  branch_id       text not null references public.branches (id) on update restrict on delete restrict,
  semester        smallint not null check (semester between 1 and 8),
  year            smallint not null check (year between 1 and 4),
  ord             smallint not null check (ord >= 1),
  course_code     text,
  title           text not null check (char_length(title) > 0),
  lecture_hours   smallint not null default 0 check (lecture_hours >= 0),
  tutorial_hours  smallint not null default 0 check (tutorial_hours >= 0),
  practical_hours smallint not null default 0 check (practical_hours >= 0),
  credits         smallint not null default 0 check (credits >= 0),
  subject_type    text not null check (subject_type in ('core', 'audit', 'eaa', 'elective_slot', 'project')),
  note            text not null default '',
  effective_from  text not null default '',
  source_url      text not null default '',
  constraint subjects_position_unique unique (branch_id, semester, ord),
  constraint subjects_year_matches_semester check (year = ((semester + 1) / 2))
);
create index subjects_branch_semester_idx on public.subjects (branch_id, semester);

------------------------------------------------------------------------------------------------
-- resource_submissions: what a student proposes. Never public.
------------------------------------------------------------------------------------------------
create table public.resource_submissions (
  id                uuid primary key default gen_random_uuid(),
  submitter_id      uuid not null references public.profiles (id) on delete cascade,
  branch_id         text not null references public.branches (id),
  semester          smallint not null check (semester between 1 and 8),
  -- Either a catalog subject, or free text when the catalog has nothing suitable.
  subject_id        text references public.subjects (id),
  custom_subject    text check (custom_subject is null or char_length(custom_subject) between 3 and 120),
  title             text not null check (char_length(title) between 5 and 150),
  description       text not null default '' check (char_length(description) <= 1000),
  category          text not null check (category in ('notes', 'pyq', 'midsem', 'endsem', 'lab', 'practice', 'syllabus', 'reference')),
  source_url        text not null check (source_url ~ '^https://[^\s/]+\.[^\s/]+(/\S*)?$' and char_length(source_url) <= 2000),
  -- Optional credit the submitter chooses to show publicly. Profile names are never published.
  contributor_name  text check (contributor_name is null or char_length(contributor_name) <= 80),
  status            text not null default 'submitted'
                    check (status in ('submitted', 'in_review', 'changes_requested', 'recommended', 'rejected', 'published', 'withdrawn')),
  decision_note     text check (decision_note is null or char_length(decision_note) <= 1000),
  -- Advisory output of automated checks. It can block publication but can never approve anything.
  auto_check_status text not null default 'pending' check (auto_check_status in ('pending', 'passed', 'flagged')),
  auto_check_notes  text check (auto_check_notes is null or char_length(auto_check_notes) <= 2000),
  decided_by        uuid references public.profiles (id),
  decided_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint submissions_subject_or_custom check (subject_id is not null or custom_subject is not null),
  constraint submissions_decision_consistent check (
    (status in ('rejected', 'published')) = (decided_by is not null and decided_at is not null)
  )
);
create index submissions_submitter_idx on public.resource_submissions (submitter_id, created_at desc);
create index submissions_status_idx on public.resource_submissions (status, created_at);
create index submissions_branch_idx on public.resource_submissions (branch_id, semester);
create index submissions_subject_idx on public.resource_submissions (subject_id);

create trigger submissions_set_updated_at before update on public.resource_submissions
  for each row execute function public.set_updated_at();

------------------------------------------------------------------------------------------------
-- resources: the public library. Rows are created only by public.publish_submission().
------------------------------------------------------------------------------------------------
create table public.resources (
  id               uuid primary key default gen_random_uuid(),
  subject_id       text not null references public.subjects (id),
  submission_id    uuid unique references public.resource_submissions (id),
  title            text not null check (char_length(title) between 5 and 150),
  description      text not null default '' check (char_length(description) <= 1000),
  category         text not null check (category in ('notes', 'pyq', 'midsem', 'endsem', 'lab', 'practice', 'syllabus', 'reference')),
  source_url       text not null check (source_url ~ '^https://[^\s/]+\.[^\s/]+(/\S*)?$' and char_length(source_url) <= 2000),
  status           text not null default 'published' check (status in ('published', 'taken_down')),
  contributor_name text check (contributor_name is null or char_length(contributor_name) <= 80),
  published_by     uuid not null references public.profiles (id),
  published_at     timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index resources_subject_idx on public.resources (subject_id) where status = 'published';
create index resources_category_idx on public.resources (category) where status = 'published';

create trigger resources_set_updated_at before update on public.resources
  for each row execute function public.set_updated_at();

------------------------------------------------------------------------------------------------
-- reviewer_permissions: an administrator's explicit grant. Scope is one branch OR one subject.
-- Revoking sets revoked_at; rows are kept as an audit trail.
------------------------------------------------------------------------------------------------
create table public.reviewer_permissions (
  id          uuid primary key default gen_random_uuid(),
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  branch_id   text references public.branches (id),
  subject_id  text references public.subjects (id),
  granted_by  uuid not null references public.profiles (id),
  granted_at  timestamptz not null default now(),
  revoked_by  uuid references public.profiles (id),
  revoked_at  timestamptz,
  constraint reviewer_scope_exactly_one check ((branch_id is not null)::int + (subject_id is not null)::int = 1),
  constraint reviewer_revocation_consistent check ((revoked_at is null) = (revoked_by is null)),
  constraint reviewer_not_self_granted check (reviewer_id <> granted_by)
);
create unique index reviewer_permissions_active_branch_uq
  on public.reviewer_permissions (reviewer_id, branch_id) where revoked_at is null and branch_id is not null;
create unique index reviewer_permissions_active_subject_uq
  on public.reviewer_permissions (reviewer_id, subject_id) where revoked_at is null and subject_id is not null;
create index reviewer_permissions_reviewer_idx on public.reviewer_permissions (reviewer_id) where revoked_at is null;

------------------------------------------------------------------------------------------------
-- resource_reviews: append-only review log.
------------------------------------------------------------------------------------------------
create table public.resource_reviews (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.resource_submissions (id) on delete cascade,
  reviewer_id   uuid not null references public.profiles (id),
  decision      text not null check (decision in ('comment', 'request_changes', 'recommend_approval', 'recommend_rejection')),
  comment       text not null default '' check (char_length(comment) <= 2000),
  created_at    timestamptz not null default now(),
  constraint review_needs_comment check (decision = 'recommend_approval' or char_length(btrim(comment)) > 0)
);
create index reviews_submission_idx on public.resource_reviews (submission_id, created_at);
create index reviews_reviewer_idx on public.resource_reviews (reviewer_id);

------------------------------------------------------------------------------------------------
-- notifications: created only by the workflow functions.
------------------------------------------------------------------------------------------------
create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  kind          text not null check (kind in ('submission_received', 'review_comment', 'changes_requested', 'submission_recommended', 'submission_published', 'submission_rejected', 'reviewer_granted', 'reviewer_revoked')),
  title         text not null check (char_length(title) <= 150),
  body          text not null default '' check (char_length(body) <= 1000),
  submission_id uuid references public.resource_submissions (id) on delete cascade,
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

------------------------------------------------------------------------------------------------
-- reports: a signed-in user flags a published resource.
------------------------------------------------------------------------------------------------
create table public.reports (
  id              uuid primary key default gen_random_uuid(),
  resource_id     uuid not null references public.resources (id) on delete cascade,
  reporter_id     uuid not null references public.profiles (id) on delete cascade,
  reason          text not null check (reason in ('wrong_subject', 'broken_link', 'inappropriate', 'copyright', 'incorrect_content', 'other')),
  details         text not null default '' check (char_length(details) <= 1000),
  status          text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 1000),
  handled_by      uuid references public.profiles (id),
  handled_at      timestamptz,
  created_at      timestamptz not null default now(),
  constraint reports_handling_consistent check ((status = 'open') = (handled_by is null and handled_at is null))
);
-- One open report per user per resource, so a single account cannot flood the queue.
create unique index reports_one_open_per_user_uq on public.reports (resource_id, reporter_id) where status = 'open';
create index reports_status_idx on public.reports (status, created_at);
