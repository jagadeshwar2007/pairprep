-- PairPrep security layer: privileges, Row Level Security, and the privileged workflow functions.
--
-- Model
--   * Table privileges are deny-by-default, then granted per table and, for writes, per COLUMN. Column grants are
--     what stop a user from setting their own `role`, a submission's `status`, a review's `reviewer_id`, etc.
--   * RLS policies decide which ROWS each signed-in user may touch.
--   * Anything that changes workflow state (review, publish, reject, grant/revoke reviewer access, report handling,
--     notifications) is a SECURITY DEFINER function that checks the caller itself using auth.uid(). There are no
--     INSERT/UPDATE/DELETE grants on the tables those functions write, so they cannot be bypassed from the client.
--   * The service-role key is not needed by the application and is never used by this schema.
--
-- Roles: 'student' (default) and 'admin' live in profiles.role. Reviewer access is never a role; it is an
-- administrator-created row in reviewer_permissions scoped to a branch or a subject.
--
-- There is deliberately no endpoint that makes someone an administrator. See supabase/README.md for the one-off
-- SQL an owner runs in the Supabase SQL editor.

------------------------------------------------------------------------------------------------
-- 0. Start from nothing, for PairPrep's own objects only. Supabase grants broad default privileges to anon and
--    authenticated on new tables and functions; remove them here, then grant back exactly what is needed below.
--    Nothing outside the objects listed here is touched (no schema-wide revoke, no change to default privileges).
------------------------------------------------------------------------------------------------
revoke all on table public.profiles, public.branches, public.subjects, public.resources, public.resource_submissions, public.reviewer_permissions, public.resource_reviews, public.notifications, public.reports
  from anon, authenticated;

------------------------------------------------------------------------------------------------
-- 1. Identity helpers
------------------------------------------------------------------------------------------------
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

-- True when the CALLER holds an active reviewer permission covering the submission and did not write it.
create function public.reviewer_covers_submission(p_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.resource_submissions s
    join public.reviewer_permissions rp
      on rp.reviewer_id = (select auth.uid())
     and rp.revoked_at is null
     and (rp.branch_id = s.branch_id or (rp.subject_id is not null and rp.subject_id = s.subject_id))
    where s.id = p_submission_id
      and s.submitter_id <> (select auth.uid())
  );
$$;

------------------------------------------------------------------------------------------------
-- 2. Profiles: created by a trigger on sign-up, always as 'student'.
------------------------------------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    left(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''), 80),
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger pairprep_on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Defence in depth on top of the column grants: even if a grant were widened by mistake, the API roles
-- (anon, authenticated) can never change a profile's role or id. Runs as the caller, so current_user is the API role.
create function public.guard_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'profile id cannot change' using errcode = '42501';
  end if;
  if new.role is distinct from old.role and current_user in ('anon', 'authenticated') then
    raise exception 'role can only be changed by a database administrator' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_update before update on public.profiles
  for each row execute function public.guard_profile_update();

------------------------------------------------------------------------------------------------
-- 3. Submission integrity triggers
------------------------------------------------------------------------------------------------
-- A chosen subject must belong to the chosen branch and semester.
create function public.validate_submission_subject()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.subject_id is not null and not exists (
    select 1 from public.subjects s
    where s.id = new.subject_id and s.branch_id = new.branch_id and s.semester = new.semester
  ) then
    raise exception 'subject does not belong to the chosen branch and semester' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger submissions_validate_subject before insert or update of subject_id, branch_id, semester
  on public.resource_submissions
  for each row execute function public.validate_submission_subject();

-- At most 10 submissions per user per rolling day.
create function public.limit_submission_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    select count(*) from public.resource_submissions s
    where s.submitter_id = new.submitter_id and s.created_at > now() - interval '1 day'
  ) >= 10 then
    raise exception 'submission limit reached, try again tomorrow' using errcode = '54000';
  end if;
  return new;
end;
$$;

create trigger submissions_rate_limit before insert on public.resource_submissions
  for each row execute function public.limit_submission_rate();

------------------------------------------------------------------------------------------------
-- 4. Internal notification helper (not callable from the API)
------------------------------------------------------------------------------------------------
create function public.notify_user(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_submission_id uuid
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, submission_id)
  values (p_user_id, p_kind, left(p_title, 150), left(coalesce(p_body, ''), 1000), p_submission_id);
$$;

create function public.on_submission_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify_user(new.submitter_id, 'submission_received', 'Submission received',
    'Your resource "' || left(new.title, 100) || '" is waiting for review.', new.id);
  return new;
end;
$$;

create trigger submissions_notify_created after insert on public.resource_submissions
  for each row execute function public.on_submission_created();

------------------------------------------------------------------------------------------------
-- 5. Row Level Security
------------------------------------------------------------------------------------------------
alter table public.profiles             enable row level security;
alter table public.branches             enable row level security;
alter table public.subjects             enable row level security;
alter table public.resources            enable row level security;
alter table public.resource_submissions enable row level security;
alter table public.reviewer_permissions enable row level security;
alter table public.resource_reviews     enable row level security;
alter table public.notifications        enable row level security;
alter table public.reports              enable row level security;

-- Catalog: public read-only. No write policy exists, so only the migration owner can change it.
create policy branches_public_read on public.branches for select to anon, authenticated using (true);

create policy subjects_public_read on public.subjects for select to anon, authenticated using (true);

-- profiles: you see yourself; administrators see everyone. You may rename yourself (column grant limits it to display_name).
create policy profiles_select_self_or_admin on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- resources: anyone reads PUBLISHED rows. Administrators also see taken-down rows. Nobody can write directly.
create policy resources_public_read_published on public.resources for select to anon, authenticated
  using (status = 'published');

create policy resources_admin_read_all on public.resources for select to authenticated
  using (public.is_admin());

-- resource_submissions
--   read:   the submitter, administrators, and reviewers whose active permission covers it (never their own submission)
--   insert: any signed-in user, only as themselves, only into the initial state (column grants fix the rest)
--   update: the submitter, only content fields, only while it is still theirs to edit
create policy submissions_select on public.resource_submissions for select to authenticated
  using (
    submitter_id = (select auth.uid())
    or public.is_admin()
    or public.reviewer_covers_submission(id)
  );

create policy submissions_insert_own on public.resource_submissions for insert to authenticated
  with check (
    submitter_id = (select auth.uid())
    and status = 'submitted'
    and auto_check_status = 'pending'
    and decided_by is null
    and decision_note is null
    and auto_check_notes is null
  );

create policy submissions_update_own_content on public.resource_submissions for update to authenticated
  using (submitter_id = (select auth.uid()) and status in ('submitted', 'changes_requested'))
  with check (submitter_id = (select auth.uid()) and status in ('submitted', 'changes_requested'));

-- reviewer_permissions: a reviewer sees their own grants; administrators see all. Writes only via functions below.
create policy reviewer_permissions_select on public.reviewer_permissions for select to authenticated
  using (reviewer_id = (select auth.uid()) or public.is_admin());

-- resource_reviews: visible to whoever can see the submission (submitter, covering reviewers, administrators).
-- The sub-select is itself filtered by the submissions policy above.
create policy reviews_select on public.resource_reviews for select to authenticated
  using (exists (select 1 from public.resource_submissions s where s.id = resource_reviews.submission_id));

-- notifications: private to the recipient.
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- reports: a signed-in user files a report about a published resource and can read their own; administrators read all.
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_admin());

create policy reports_insert_own on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and status = 'open'
    and exists (select 1 from public.resources r where r.id = reports.resource_id and r.status = 'published')
  );

------------------------------------------------------------------------------------------------
-- 6. Table and column privileges
------------------------------------------------------------------------------------------------
grant select on public.branches, public.subjects to anon, authenticated;

-- Public library columns only. published_by and submission_id stay private, so `select *` is refused for the
-- API roles: always name the columns (src/lib/supabase/resources.ts does).
grant select (id, subject_id, title, description, category, source_url, status, contributor_name, published_at, created_at, updated_at)
  on public.resources to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

grant select on public.resource_submissions to authenticated;
grant insert (submitter_id, branch_id, semester, subject_id, custom_subject, title, description, category, source_url, contributor_name)
  on public.resource_submissions to authenticated;
grant update (subject_id, custom_subject, title, description, category, source_url, contributor_name)
  on public.resource_submissions to authenticated;

grant select on public.reviewer_permissions to authenticated;
grant select on public.resource_reviews to authenticated;

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

grant select on public.reports to authenticated;
grant insert (resource_id, reporter_id, reason, details) on public.reports to authenticated;

------------------------------------------------------------------------------------------------
-- 7. Workflow functions (SECURITY DEFINER; every one authenticates the caller itself)
------------------------------------------------------------------------------------------------

-- Submitter: withdraw.
create function public.withdraw_submission(p_submission_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '28000'; end if;
  update public.resource_submissions
     set status = 'withdrawn'
   where id = p_submission_id and submitter_id = v_uid
     and status in ('submitted', 'in_review', 'changes_requested', 'recommended');
  if not found then raise exception 'submission not found or cannot be withdrawn' using errcode = 'P0002'; end if;
end;
$$;

-- Submitter: send an edited submission back for review after changes were requested.
create function public.resubmit_submission(p_submission_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '28000'; end if;
  update public.resource_submissions
     set status = 'submitted'
   where id = p_submission_id and submitter_id = v_uid and status = 'changes_requested';
  if not found then raise exception 'submission not found or not awaiting changes' using errcode = 'P0002'; end if;
end;
$$;

-- Reviewer: record a review. Requires an active permission covering the submission; refuses the reviewer's own work.
-- A review can only RECOMMEND. It never publishes.
create function public.submit_review(p_submission_id uuid, p_decision text, p_comment text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sub public.resource_submissions%rowtype;
  v_review_id uuid;
  v_status text;
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '28000'; end if;

  select * into v_sub from public.resource_submissions where id = p_submission_id for update;
  -- Same message for "missing" and "not yours", so ids cannot be probed.
  if not found then raise exception 'not permitted' using errcode = '42501'; end if;
  if v_sub.submitter_id = v_uid then raise exception 'reviewers cannot review their own submission' using errcode = '42501'; end if;
  if not public.reviewer_covers_submission(p_submission_id) then raise exception 'not permitted' using errcode = '42501'; end if;
  if v_sub.status not in ('submitted', 'in_review', 'recommended') then
    raise exception 'this submission is not open for review' using errcode = '55000';
  end if;

  insert into public.resource_reviews (submission_id, reviewer_id, decision, comment)
  values (p_submission_id, v_uid, p_decision, coalesce(p_comment, ''))
  returning id into v_review_id;

  v_status := case p_decision
    when 'request_changes'     then 'changes_requested'
    when 'recommend_approval'  then 'recommended'
    when 'recommend_rejection' then 'in_review'
    else case when v_sub.status = 'submitted' then 'in_review' else v_sub.status end
  end;

  update public.resource_submissions set status = v_status where id = p_submission_id;

  if p_decision = 'request_changes' then
    perform public.notify_user(v_sub.submitter_id, 'changes_requested', 'Changes requested',
      'A reviewer asked for changes to "' || left(v_sub.title, 100) || '".', p_submission_id);
  elsif p_decision = 'comment' then
    perform public.notify_user(v_sub.submitter_id, 'review_comment', 'New review comment',
      'A reviewer commented on "' || left(v_sub.title, 100) || '".', p_submission_id);
  end if;

  return v_review_id;
end;
$$;

-- Administrator: choose or correct the catalog subject of a submission (needed before publishing a free-text one).
create function public.assign_submission_subject(p_submission_id uuid, p_subject_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'administrator required' using errcode = '42501'; end if;
  update public.resource_submissions s
     set subject_id = p_subject_id
   where s.id = p_submission_id
     and s.status in ('submitted', 'in_review', 'changes_requested', 'recommended')
     and exists (select 1 from public.subjects sub where sub.id = p_subject_id and sub.branch_id = s.branch_id and sub.semester = s.semester);
  if not found then raise exception 'submission not found, closed, or subject outside its branch and semester' using errcode = 'P0002'; end if;
end;
$$;

-- Administrator: final approval. This is the ONLY code path that inserts into public.resources.
create function public.publish_submission(p_submission_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sub public.resource_submissions%rowtype;
  v_resource_id uuid;
begin
  if not public.is_admin() then raise exception 'administrator required' using errcode = '42501'; end if;

  select * into v_sub from public.resource_submissions where id = p_submission_id for update;
  if not found then raise exception 'submission not found' using errcode = 'P0002'; end if;
  if v_sub.submitter_id = v_uid then raise exception 'administrators cannot approve their own submission' using errcode = '42501'; end if;
  if v_sub.status <> 'recommended' then raise exception 'a reviewer must recommend approval first' using errcode = '55000'; end if;
  if not exists (
    select 1 from public.resource_reviews r
    where r.submission_id = p_submission_id and r.decision = 'recommend_approval' and r.reviewer_id <> v_uid
  ) then
    raise exception 'approval needs a recommendation from a reviewer other than the approving administrator' using errcode = '55000';
  end if;
  -- Automated checks can stop a publication, never start one.
  if v_sub.auto_check_status = 'flagged' then raise exception 'flagged by automated checks' using errcode = '55000'; end if;
  if v_sub.subject_id is null then raise exception 'assign a catalog subject before publishing' using errcode = '55000'; end if;

  insert into public.resources (subject_id, submission_id, title, description, category, source_url, contributor_name, published_by)
  values (v_sub.subject_id, v_sub.id, v_sub.title, v_sub.description, v_sub.category, v_sub.source_url, v_sub.contributor_name, v_uid)
  returning id into v_resource_id;

  update public.resource_submissions
     set status = 'published', decided_by = v_uid, decided_at = now()
   where id = p_submission_id;

  perform public.notify_user(v_sub.submitter_id, 'submission_published', 'Resource published',
    '"' || left(v_sub.title, 100) || '" is now in the library.', p_submission_id);

  return v_resource_id;
end;
$$;

-- Administrator: reject.
create function public.reject_submission(p_submission_id uuid, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sub public.resource_submissions%rowtype;
begin
  if not public.is_admin() then raise exception 'administrator required' using errcode = '42501'; end if;

  select * into v_sub from public.resource_submissions where id = p_submission_id for update;
  if not found then raise exception 'submission not found' using errcode = 'P0002'; end if;
  if v_sub.status in ('published', 'rejected', 'withdrawn') then raise exception 'submission is already closed' using errcode = '55000'; end if;

  update public.resource_submissions
     set status = 'rejected', decided_by = v_uid, decided_at = now(), decision_note = left(nullif(btrim(coalesce(p_note, '')), ''), 1000)
   where id = p_submission_id;

  perform public.notify_user(v_sub.submitter_id, 'submission_rejected', 'Submission not accepted',
    '"' || left(v_sub.title, 100) || '" was not accepted.', p_submission_id);
end;
$$;

-- Administrator: grant reviewer access, scoped to exactly one branch or one subject.
create function public.grant_reviewer_permission(p_reviewer_id uuid, p_branch_id text default null, p_subject_id text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if not public.is_admin() then raise exception 'administrator required' using errcode = '42501'; end if;
  if p_reviewer_id = v_uid then raise exception 'administrators cannot grant reviewer access to themselves' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = p_reviewer_id) then raise exception 'unknown user' using errcode = 'P0002'; end if;

  insert into public.reviewer_permissions (reviewer_id, branch_id, subject_id, granted_by)
  values (p_reviewer_id, p_branch_id, p_subject_id, v_uid)
  returning id into v_id;

  perform public.notify_user(p_reviewer_id, 'reviewer_granted', 'Reviewer access granted',
    'You can now review submissions in your assigned scope.', null);
  return v_id;
end;
$$;

-- Administrator: revoke reviewer access (kept as an audit row).
create function public.revoke_reviewer_permission(p_permission_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reviewer uuid;
begin
  if not public.is_admin() then raise exception 'administrator required' using errcode = '42501'; end if;

  update public.reviewer_permissions
     set revoked_at = now(), revoked_by = v_uid
   where id = p_permission_id and revoked_at is null
  returning reviewer_id into v_reviewer;
  if not found then raise exception 'permission not found or already revoked' using errcode = 'P0002'; end if;

  perform public.notify_user(v_reviewer, 'reviewer_revoked', 'Reviewer access removed',
    'One of your reviewer permissions was removed.', null);
end;
$$;

-- Administrator: close a report.
create function public.resolve_report(p_report_id uuid, p_status text, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'administrator required' using errcode = '42501'; end if;
  if p_status not in ('resolved', 'dismissed') then raise exception 'status must be resolved or dismissed' using errcode = '22023'; end if;

  update public.reports
     set status = p_status, handled_by = (select auth.uid()), handled_at = now(),
         resolution_note = left(nullif(btrim(coalesce(p_note, '')), ''), 1000)
   where id = p_report_id and status = 'open';
  if not found then raise exception 'report not found or already handled' using errcode = 'P0002'; end if;
end;
$$;

-- Administrator: take a published resource down, or put it back.
create function public.set_resource_status(p_resource_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'administrator required' using errcode = '42501'; end if;
  if p_status not in ('published', 'taken_down') then raise exception 'invalid status' using errcode = '22023'; end if;
  update public.resources set status = p_status where id = p_resource_id;
  if not found then raise exception 'resource not found' using errcode = 'P0002'; end if;
end;
$$;

------------------------------------------------------------------------------------------------
-- 8. Function privileges. Every function PairPrep creates is first closed to everyone (PostgreSQL grants EXECUTE to
--    PUBLIC by default, and Supabase adds anon/authenticated), then opened to exactly the roles below.
--    Trigger functions and notify_user get no grant at all, so they cannot be called from the API.
------------------------------------------------------------------------------------------------
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon, authenticated;
revoke all on function public.reviewer_covers_submission(uuid) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.guard_profile_update() from public, anon, authenticated;
revoke all on function public.validate_submission_subject() from public, anon, authenticated;
revoke all on function public.limit_submission_rate() from public, anon, authenticated;
revoke all on function public.notify_user(uuid, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.on_submission_created() from public, anon, authenticated;
revoke all on function public.withdraw_submission(uuid) from public, anon, authenticated;
revoke all on function public.resubmit_submission(uuid) from public, anon, authenticated;
revoke all on function public.submit_review(uuid, text, text) from public, anon, authenticated;
revoke all on function public.assign_submission_subject(uuid, text) from public, anon, authenticated;
revoke all on function public.publish_submission(uuid) from public, anon, authenticated;
revoke all on function public.reject_submission(uuid, text) from public, anon, authenticated;
revoke all on function public.grant_reviewer_permission(uuid, text, text) from public, anon, authenticated;
revoke all on function public.revoke_reviewer_permission(uuid) from public, anon, authenticated;
revoke all on function public.resolve_report(uuid, text, text) from public, anon, authenticated;
revoke all on function public.set_resource_status(uuid, text) from public, anon, authenticated;

-- Used inside policies, so anon needs it too (it returns false when nobody is signed in).
grant execute on function public.is_admin()                                      to anon, authenticated;
grant execute on function public.reviewer_covers_submission(uuid)               to authenticated;
grant execute on function public.withdraw_submission(uuid)                       to authenticated;
grant execute on function public.resubmit_submission(uuid)                       to authenticated;
grant execute on function public.submit_review(uuid, text, text)                 to authenticated;
grant execute on function public.assign_submission_subject(uuid, text)           to authenticated;
grant execute on function public.publish_submission(uuid)                        to authenticated;
grant execute on function public.reject_submission(uuid, text)                   to authenticated;
grant execute on function public.grant_reviewer_permission(uuid, text, text)     to authenticated;
grant execute on function public.revoke_reviewer_permission(uuid)                to authenticated;
grant execute on function public.resolve_report(uuid, text, text)                to authenticated;
grant execute on function public.set_resource_status(uuid, text)                 to authenticated;

------------------------------------------------------------------------------------------------
-- 9. Defence in depth for the server-side secret key (role service_role).
--    That role bypasses RLS by design, so RLS alone cannot stop a background job (automated checks, an import
--    script) from writing straight to the tables that decide what students see. Take the privileges away instead:
--    the only way to publish, review or grant reviewer access is then the SECURITY DEFINER functions above, which
--    run as the table owner and require a signed-in administrator or reviewer. Automated checks keep the one thing
--    they legitimately need: recording an advisory result. Database owners (SQL editor, migrations) are unaffected.
------------------------------------------------------------------------------------------------
revoke insert, update, delete on public.resources            from service_role;
revoke insert, update, delete on public.reviewer_permissions from service_role;
revoke insert, update, delete on public.resource_reviews     from service_role;
revoke update on public.resource_submissions                 from service_role;
grant update (auto_check_status, auto_check_notes) on public.resource_submissions to service_role;
