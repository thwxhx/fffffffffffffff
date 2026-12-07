-- =============================================================================
-- NotCooked · 0002 · Permission helpers + Row Level Security on every table
--
-- Roles are checked LIVE from the tables on every request (not from the login
-- token), so revoking CR access or moving a student takes effect immediately.
-- Helpers are SECURITY DEFINER so they can read the tables they check without
-- recursing into these same policies. They live in `private`, which the
-- Supabase API does not expose.
-- =============================================================================

-- ---------- Helpers ----------------------------------------------------------
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and status = 'active')
$$;

create or replace function private.my_batch() returns uuid
language sql stable security definer set search_path = '' as $$
  select batch_id from public.profiles where id = auth.uid() and status = 'active'
$$;

create or replace function private.my_joined_at() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select joined_at from public.batch_memberships where student_id = auth.uid() and left_at is null
$$;

-- Active CR of this class (and still an active member of it).
create or replace function private.is_cr_of(p_batch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_batch is not null and exists (
    select 1 from public.class_reps cr join public.profiles p on p.id = cr.user_id
    where cr.user_id = auth.uid() and cr.batch_id = p_batch and cr.revoked_at is null
      and p.status = 'active' and p.batch_id = p_batch)
$$;

-- CR allowed by the admin to see each student's status (otherwise totals only).
create or replace function private.cr_sees_individuals(p_batch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_cr_of(p_batch) and exists (
    select 1 from public.class_reps where user_id = auth.uid() and batch_id = p_batch and revoked_at is null and can_view_individual)
$$;

create or replace function private.term_batch(p_term uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select batch_id from public.terms where id = p_term
$$;

create or replace function private.term_is_current(p_term uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.batches b where b.current_term_id = p_term)
$$;

create or replace function private.assignment_batch(p_assignment uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.batch_id from public.assignments a join public.terms t on t.id = a.term_id where a.id = p_assignment
$$;

-- Read a semester's notes/subjects: its own class (incl. past semesters), its CRs, admins.
create or replace function private.can_read_term(p_term uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or private.term_batch(p_term) = private.my_batch() or private.is_cr_of(private.term_batch(p_term))
$$;

-- Change a semester's notes/subjects: admins, or that class's CR for the CURRENT semester only.
create or replace function private.can_edit_term(p_term uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or (private.is_cr_of(private.term_batch(p_term)) and private.term_is_current(p_term))
$$;

/**
 * Who can see an assignment:
 *  - admins; CRs of that class;
 *  - students of that class, if not deleted, and either
 *      class-wide and due after they joined (late joiners don't inherit old overdue work), or
 *      they are an explicit recipient.
 * Students who move class lose access to the old class's work (batch check).
 */
create or replace function private.can_see_assignment(p_id uuid, p_term uuid, p_audience public.audience_type, p_due timestamptz, p_deleted timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin()
      or private.is_cr_of(private.term_batch(p_term))
      or (p_deleted is null
          and private.term_batch(p_term) = private.my_batch()
          and ((p_audience = 'class' and p_due > coalesce(private.my_joined_at(), '-infinity'::timestamptz))
               or exists (select 1 from public.assignment_recipients r where r.assignment_id = p_id and r.student_id = auth.uid())))
$$;

grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------- Profiles: protected columns ------------------------------------
-- Through the API nobody (not even an admin) can change id, email, role or class
-- directly. Class moves go through admin functions that keep history; roles are
-- changed only with SQL by the project owner.
create or replace function private.guard_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.id is distinct from old.id or new.email is distinct from old.email
       or new.role is distinct from old.role or new.batch_id is distinct from old.batch_id then
      raise exception 'These profile fields can only be changed by the admin tools' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function private.guard_profile();

-- ---------- Enable RLS everywhere; signed-out visitors get nothing ----------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
revoke all on all tables in schema public from anon;

-- ---------- Policies ---------------------------------------------------------
-- Settings & reference data: readable when signed in, writable by admins.
create policy settings_read  on public.app_settings for select to authenticated using (true);
create policy settings_write on public.app_settings for update to authenticated using (private.is_admin()) with check (private.is_admin());

create policy branches_read  on public.branches for select to authenticated using (true);
create policy branches_write on public.branches for all    to authenticated using (private.is_admin()) with check (private.is_admin());

create policy batches_read   on public.batches for select to authenticated using (true);
create policy batches_insert on public.batches for insert to authenticated with check (private.is_admin());
create policy batches_update on public.batches for update to authenticated using (private.is_admin()) with check (private.is_admin());

create policy terms_read on public.terms for select to authenticated using (true);
-- terms are created/changed only by promote/revert/create-class functions.

create policy subjects_read  on public.subjects for select to authenticated using (private.can_read_term(term_id));
create policy subjects_write on public.subjects for all    to authenticated using (private.can_edit_term(term_id)) with check (private.can_edit_term(term_id));

-- People
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_admin() or private.is_cr_of(batch_id));
create policy profiles_admin_update on public.profiles for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
-- students edit their own name/roll/theme through update_my_profile() / set_my_theme().

create policy memberships_read on public.batch_memberships for select to authenticated
  using (student_id = auth.uid() or private.is_admin());

create policy class_reps_read on public.class_reps for select to authenticated
  using (user_id = auth.uid() or private.is_admin() or batch_id = private.my_batch());

-- Assignments (writes only through publish/update/delete functions)
create policy assignments_read on public.assignments for select to authenticated
  using (private.can_see_assignment(id, term_id, audience, due_at, deleted_at));

create policy recipients_read on public.assignment_recipients for select to authenticated
  using (student_id = auth.uid() or private.is_admin() or private.is_cr_of(private.assignment_batch(assignment_id)));

-- A student sees only their own progress. CRs see others' only if the admin allowed it.
create policy progress_read on public.assignment_progress for select to authenticated
  using (student_id = auth.uid() or private.is_admin() or private.cr_sees_individuals(private.assignment_batch(assignment_id)));
-- writes only through set_completion().

-- Notifications
create policy notifications_read on public.notifications for select to authenticated
  using (private.is_admin() or sender_id = auth.uid()
         or exists (select 1 from public.notification_recipients r where r.notification_id = id and r.recipient_id = auth.uid()));
create policy notif_recipients_read on public.notification_recipients for select to authenticated
  using (recipient_id = auth.uid() or private.is_admin());
-- read state changes through mark_notifications_read().

-- Notes: read by the class (incl. earlier semesters); edited by its CR (current semester) or admins.
create policy modules_read  on public.note_modules for select to authenticated using (private.can_read_term(term_id));
create policy modules_write on public.note_modules for all    to authenticated
  using (private.can_edit_term(term_id))
  with check (private.can_edit_term(term_id)
              and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.term_id = note_modules.term_id)));

create policy notes_read  on public.notes for select to authenticated
  using (exists (select 1 from public.note_modules m where m.id = module_id and private.can_read_term(m.term_id)));
create policy notes_write on public.notes for all to authenticated
  using (exists (select 1 from public.note_modules m where m.id = module_id and private.can_edit_term(m.term_id)))
  with check (exists (select 1 from public.note_modules m where m.id = module_id and private.can_edit_term(m.term_id)));

-- Requests & bug reports: the student's own, and admins.
create policy class_requests_read on public.class_change_requests for select to authenticated
  using (student_id = auth.uid() or private.is_admin());
create policy bugs_read on public.bug_reports for select to authenticated
  using (student_id = auth.uid() or private.is_admin());

create policy promotions_read on public.promotions for select to authenticated
  using (private.is_admin() or batch_id = private.my_batch() or private.is_cr_of(batch_id));

-- Admin-managed media
create policy avatars_read on public.cr_avatars for select to authenticated
  using (private.is_admin() or exists (select 1 from public.class_reps cr
         where cr.id = class_rep_id and (cr.batch_id = private.my_batch() or cr.user_id = auth.uid())));
create policy avatars_write on public.cr_avatars for all to authenticated using (private.is_admin()) with check (private.is_admin());

create policy memes_read  on public.meme_levels for select to authenticated using (true);
create policy memes_write on public.meme_levels for all    to authenticated using (private.is_admin()) with check (private.is_admin());

-- Audit log: admins can read; nobody can add, edit or delete through the API.
create policy activity_read on public.activity_logs for select to authenticated using (private.is_admin());

-- auth_throttle: RLS on, no policies → only the server (secret key) can use it.
