-- =============================================================================
-- NotCooked · 0003 · Database functions (the app's "API")
--
-- Every privileged action is a SECURITY DEFINER function that re-checks the
-- caller's rights itself and writes the audit log in the same transaction.
-- Errors use readable messages; permission errors use SQLSTATE 42501.
-- The app calls these with supabase.rpc('<name>', { ...args }) — see lib/supabase/rpc.ts.
-- =============================================================================

-- ---------- Internal helpers -------------------------------------------------
create or replace function private.forbid(p_msg text default 'You don''t have permission to do that.') returns void
language plpgsql as $$ begin raise exception '%', p_msg using errcode = '42501'; end $$;

create or replace function private.fail(p_msg text) returns void
language plpgsql as $$ begin raise exception '%', p_msg using errcode = 'P0001'; end $$;

create or replace function private.actor_label() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select full_name from public.profiles where id = auth.uid()), 'System')
$$;

create or replace function private.log(p_action text, p_summary text, p_target_type text default null,
                                       p_target_id text default null, p_batch uuid default null, p_meta jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.activity_logs (actor_id, actor_label, action, target_type, target_id, batch_id, summary, metadata)
  values (auth.uid(), private.actor_label(), p_action, p_target_type, p_target_id, p_batch, p_summary, p_meta)
$$;

create or replace function private.my_grant(p_batch uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.class_reps where user_id = auth.uid() and batch_id = p_batch and revoked_at is null limit 1
$$;

create or replace function private.require_active() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null or not exists (select 1 from public.profiles where id = v and status = 'active') then
    perform private.forbid('Your account isn''t active.');
  end if;
  return v;
end $$;

create or replace function private.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin if not private.is_admin() then perform private.forbid(); end if; end $$;

create or replace function private.require_cr_or_admin(p_batch uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_admin() or private.is_cr_of(p_batch)) then
    perform private.forbid('Only this class''s representative or an admin can do that.');
  end if;
end $$;

/** Admission-number rules (mirrors lib/admission.ts). Null = valid, otherwise the error. */
create or replace function private.check_admission(p text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare m text[]; s public.app_settings;
begin
  m := regexp_match(lower(btrim(p)), '^([a-z]+)([0-9]{2})([a-z]+)([0-9]+)$');
  if m is null then return 'Use the format on your ID card, e.g. b26co152.'; end if;
  select * into s from public.app_settings where id = 1;
  if not (m[1] = any (s.admission_prefixes)) then return format('"%s" isn''t a recognised admission prefix.', m[1]); end if;
  if not exists (select 1 from public.branches where code = m[3] and active) then return format('"%s" isn''t a recognised branch code.', upper(m[3])); end if;
  if char_length(m[4]) not between s.admission_serial_min and s.admission_serial_max then
    return format('The number after the branch code should have %s–%s digits.', s.admission_serial_min, s.admission_serial_max);
  end if;
  return null;
end $$;

/** Is this student given this assignment? (class-wide and joined before the deadline, or an explicit recipient) */
create or replace function private.student_has_assignment(p_assignment uuid, p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assignments a
    join public.terms t on t.id = a.term_id
    join public.profiles p on p.id = p_student and p.batch_id = t.batch_id and p.status = 'active'
    where a.id = p_assignment and a.deleted_at is null
      and ((a.audience = 'class' and a.due_at > coalesce(
              (select m.joined_at from public.batch_memberships m where m.student_id = p_student and m.left_at is null),
              '-infinity'::timestamptz))
           or exists (select 1 from public.assignment_recipients r where r.assignment_id = a.id and r.student_id = p_student)))
$$;

create or replace function private.eligible_students(p_assignment uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.assignments a
  join public.terms t on t.id = a.term_id
  join public.profiles p on p.batch_id = t.batch_id and p.status = 'active'
  where a.id = p_assignment and private.student_has_assignment(a.id, p.id)
$$;

/** Insert one notification and one recipient row per student. Returns how many got it. */
create or replace function private.notify(p_recipients uuid[], p_type public.notification_type, p_title text, p_body text,
                                          p_priority public.priority_level default 'normal', p_assignment uuid default null,
                                          p_term uuid default null, p_batch uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_count integer; v_grant uuid; v_label text;
begin
  if p_recipients is null or cardinality(p_recipients) = 0 then return 0; end if;
  v_grant := case when p_batch is null then null else private.my_grant(p_batch) end;
  v_label := case
    when auth.uid() is null then null
    when v_grant is not null then private.actor_label() || ' (CR)'
    when private.is_admin() then private.actor_label() || ' (Admin)'
    else private.actor_label() end;
  insert into public.notifications (sender_id, sender_label, sender_grant_id, term_id, type, title, body, priority, assignment_id)
  values (auth.uid(), v_label, v_grant, p_term, p_type, left(p_title, 200), left(p_body, 1000), p_priority, p_assignment)
  returning id into v_id;
  insert into public.notification_recipients (notification_id, recipient_id)
  select v_id, r from (select distinct unnest(p_recipients) as r) x
  where exists (select 1 from public.profiles p where p.id = x.r);
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function private.admin_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(id), '{}') from public.profiles where role = 'admin' and status = 'active'
$$;

-- =============================================================================
-- Sign-up & sign-in (called by lib/auth/actions.ts and Supabase Auth)
-- =============================================================================

/** Public settings the sign-up page needs. Safe for signed-out visitors. */
create or replace function public.public_signup_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'email_domain', s.email_domain,
    'require_approval', s.require_approval,
    'admission_prefixes', to_jsonb(s.admission_prefixes),
    'admission_serial_min', s.admission_serial_min,
    'admission_serial_max', s.admission_serial_max,
    'branches', coalesce((select jsonb_agg(jsonb_build_object('code', b.code, 'name', b.name, 'active', b.active) order by b.code) from public.branches b), '[]'),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('batch_id', bt.id, 'name', t.display_name, 'department', bt.department) order by t.display_name)
                         from public.batches bt join public.terms t on t.id = bt.current_term_id where bt.is_active), '[]'))
  from public.app_settings s where s.id = 1
$$;

/** Before sending a code: is the roll number free in that class, is the admission number unused? (server only) */
create or replace function public.signup_precheck(p_batch_id uuid, p_roll_no integer, p_admission_no text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'roll_taken', exists (select 1 from public.profiles where batch_id = p_batch_id and roll_no = p_roll_no),
    'admission_taken', p_admission_no is not null and exists (select 1 from public.profiles where admission_no = lower(p_admission_no)))
$$;

/**
 * Per-email limits for codes (server only). Actions:
 *  send        → 60 s cooldown, max 5 per hour
 *  check       → is verification locked?
 *  verify_fail → count a wrong code; 5 wrong = locked for 15 minutes
 *  verify_ok   → clear the counters
 */
create or replace function public.auth_throttle(p_email text, p_kind text, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.auth_throttle; v_email text := lower(btrim(p_email));
begin
  insert into public.auth_throttle (email, kind) values (v_email, p_kind) on conflict do nothing;
  select * into r from public.auth_throttle where email = v_email and kind = p_kind for update;

  if p_action = 'check' then
    if r.locked_until > now() then
      return jsonb_build_object('allowed', false, 'reason', 'locked', 'retry_after', ceil(extract(epoch from r.locked_until - now()))::int);
    end if;
    return jsonb_build_object('allowed', true, 'reason', null, 'retry_after', 0);

  elsif p_action = 'send' then
    if r.last_sent_at > now() - interval '60 seconds' then
      return jsonb_build_object('allowed', false, 'reason', 'cooldown', 'retry_after', ceil(extract(epoch from r.last_sent_at + interval '60 seconds' - now()))::int);
    end if;
    if r.window_start < now() - interval '1 hour' then
      update public.auth_throttle set window_start = now(), send_count = 0 where email = v_email and kind = p_kind returning * into r;
    end if;
    if r.send_count >= 5 then
      return jsonb_build_object('allowed', false, 'reason', 'hourly', 'retry_after', ceil(extract(epoch from r.window_start + interval '1 hour' - now()))::int);
    end if;
    update public.auth_throttle set send_count = send_count + 1, last_sent_at = now() where email = v_email and kind = p_kind;
    return jsonb_build_object('allowed', true, 'reason', null, 'retry_after', 0);

  elsif p_action = 'verify_fail' then
    if r.verify_failures + 1 >= 5 then
      update public.auth_throttle set verify_failures = 0, locked_until = now() + interval '15 minutes' where email = v_email and kind = p_kind;
      return jsonb_build_object('allowed', false, 'reason', 'locked', 'retry_after', 900);
    end if;
    update public.auth_throttle set verify_failures = verify_failures + 1 where email = v_email and kind = p_kind;
    return jsonb_build_object('allowed', true, 'reason', null, 'retry_after', 0);

  elsif p_action = 'verify_ok' then
    update public.auth_throttle set verify_failures = 0, locked_until = null where email = v_email and kind = p_kind;
    return jsonb_build_object('allowed', true, 'reason', null, 'retry_after', 0);
  end if;
  raise exception 'Unknown throttle action %', p_action;
end $$;

/**
 * Supabase Auth hook "Before User Created": rejects any email outside the college
 * domain, even when someone calls the Auth API directly. Any username is allowed.
 * Enable in Supabase → Authentication → Hooks → Before User Created → this function.
 */
create or replace function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_email text := lower(btrim(event -> 'user' ->> 'email')); v_domain text;
begin
  select email_domain into v_domain from public.app_settings where id = 1;
  if v_email is null or split_part(v_email, '@', 2) <> v_domain or v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+$' then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', format('Use your college email ending in @%s.', v_domain)));
  end if;
  return '{}'::jsonb;
end $$;

/**
 * Creates the profile ONLY once the email is verified (the 6-digit code).
 * Reads just full_name / batch_id / roll_no / admission_no from sign-up metadata;
 * role is always 'student' (a forged "role" in metadata is ignored). Invalid or
 * already-taken roll/admission numbers are left empty for the student/admin to fix
 * rather than blocking verification.
 */
create or replace function private.handle_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); s public.app_settings;
        v_batch uuid; v_roll integer; v_adm text; v_name text;
begin
  if new.email_confirmed_at is null then return new; end if;
  if tg_op = 'UPDATE' and old.email_confirmed_at is not null then return new; end if;
  if exists (select 1 from public.profiles where id = new.id) then return new; end if;
  select * into s from public.app_settings where id = 1;

  v_name := left(btrim(coalesce(m ->> 'full_name', '')), 80);
  if char_length(v_name) < 2 then v_name := split_part(lower(new.email), '@', 1); end if;
  if char_length(v_name) < 2 then v_name := 'Student'; end if;

  begin v_batch := nullif(m ->> 'batch_id', '')::uuid; exception when others then v_batch := null; end;
  if v_batch is not null and not exists (select 1 from public.batches where id = v_batch and is_active) then v_batch := null; end if;

  begin v_roll := nullif(m ->> 'roll_no', '')::integer; exception when others then v_roll := null; end;
  if v_roll is not null and (v_roll not between 1 and 999 or v_batch is null
       or exists (select 1 from public.profiles where batch_id = v_batch and roll_no = v_roll)) then v_roll := null; end if;

  v_adm := lower(nullif(btrim(m ->> 'admission_no'), ''));
  if v_adm is not null and (private.check_admission(v_adm) is not null
       or exists (select 1 from public.profiles where admission_no = v_adm)) then v_adm := null; end if;

  insert into public.profiles (id, email, full_name, admission_no, roll_no, batch_id, role, status)
  values (new.id, lower(new.email), v_name, v_adm, v_roll, v_batch, 'student',
          case when s.require_approval then 'pending'::public.account_status else 'active'::public.account_status end);
  if v_batch is not null then
    insert into public.batch_memberships (student_id, batch_id, reason) values (new.id, v_batch, 'signup');
  end if;
  insert into public.activity_logs (actor_id, actor_label, action, target_type, target_id, batch_id, summary)
  values (new.id, v_name, 'account.signup', 'profile', new.id::text, v_batch, format('Signed up (%s)', lower(new.email)));
  if s.require_approval then
    perform private.notify(private.admin_ids(), 'system', format('New registration waiting: %s', v_name), lower(new.email));
  end if;
  return new;
end $$;

create trigger on_auth_user_confirmed
  after insert or update of email_confirmed_at on auth.users
  for each row execute function private.handle_auth_user();

-- =============================================================================
-- Students
-- =============================================================================

create or replace function public.update_my_profile(p_full_name text, p_roll_no integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_active(); v_batch uuid := private.my_batch();
begin
  if char_length(btrim(p_full_name)) not between 2 and 80 then perform private.fail('Enter your full name (2–80 characters).'); end if;
  if p_roll_no is null or p_roll_no not between 1 and 999 then perform private.fail('Roll number must be between 1 and 999.'); end if;
  if exists (select 1 from public.profiles where batch_id = v_batch and roll_no = p_roll_no and id <> v_me) then
    perform private.fail('That roll number is already used in your class. Check it, or contact the admin.');
  end if;
  update public.profiles set full_name = btrim(p_full_name), roll_no = p_roll_no where id = v_me;
end $$;

create or replace function public.set_my_theme(p_theme text) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set theme = p_theme where id = auth.uid()
$$;

/**
 * Tick / untick with the 60-second rule, using the DATABASE clock and completed_at
 * (correct after refresh, logout or on another device).
 * Returns { result: 'ok' | 'needs_confirmation' | 'conflict', status, completed_at, version }.
 * Pass p_expected_version to reject a stale update from another tab/device.
 */
create or replace function public.set_completion(p_assignment uuid, p_done boolean, p_confirmed boolean default false,
                                                 p_expected_version integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_active(); r public.assignment_progress;
begin
  if not private.student_has_assignment(p_assignment, v_me) then
    perform private.forbid('This assignment isn''t assigned to you.');
  end if;
  select * into r from public.assignment_progress where assignment_id = p_assignment and student_id = v_me for update;

  if found and p_expected_version is not null and r.version <> p_expected_version then
    return jsonb_build_object('result', 'conflict', 'status', r.status, 'completed_at', r.completed_at, 'version', r.version);
  end if;

  if p_done then
    if found and r.status = 'completed' then
      return jsonb_build_object('result', 'ok', 'status', r.status, 'completed_at', r.completed_at, 'version', r.version);
    end if;
    insert into public.assignment_progress as ap (assignment_id, student_id, status, completed_at)
    values (p_assignment, v_me, 'completed', now())
    on conflict (assignment_id, student_id) do update
      set status = 'completed', completed_at = now(), updated_at = now(), version = ap.version + 1
    returning * into r;
  else
    if not found or r.status = 'pending' then
      return jsonb_build_object('result', 'ok', 'status', 'pending', 'completed_at', null, 'version', coalesce(r.version, 0));
    end if;
    if now() - r.completed_at > interval '60 seconds' and not p_confirmed then
      return jsonb_build_object('result', 'needs_confirmation', 'status', r.status, 'completed_at', r.completed_at, 'version', r.version);
    end if;
    update public.assignment_progress
      set status = 'pending', completed_at = null, updated_at = now(), version = version + 1
      where assignment_id = p_assignment and student_id = v_me
      returning * into r;
  end if;
  return jsonb_build_object('result', 'ok', 'status', r.status, 'completed_at', r.completed_at, 'version', r.version);
end $$;

/** Mark some (or, with null, all) of MY notifications read. Never touches anyone else's. */
create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  update public.notification_recipients set read_at = now()
  where recipient_id = auth.uid() and read_at is null and (p_ids is null or notification_id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function public.request_class_change(p_to_batch uuid, p_reason text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_active(); v_from uuid := private.my_batch(); v_id uuid;
begin
  if p_to_batch is null or p_to_batch = v_from or not exists (select 1 from public.batches where id = p_to_batch and is_active) then
    perform private.fail('Choose a different, active class.');
  end if;
  if exists (select 1 from public.class_change_requests where student_id = v_me and status = 'pending') then
    perform private.fail('You already have a pending request. Cancel it first to make a new one.');
  end if;
  insert into public.class_change_requests (student_id, from_batch_id, to_batch_id, reason)
  values (v_me, v_from, p_to_batch, nullif(left(btrim(p_reason), 300), '')) returning id into v_id;
  perform private.notify(private.admin_ids(), 'class_change', format('Class change request from %s', private.actor_label()), p_reason);
  perform private.log('class.request', 'Requested a class change', 'class_change_request', v_id::text, v_from);
  return v_id;
end $$;

create or replace function public.cancel_class_change(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.class_change_requests set status = 'cancelled'
  where id = p_request and student_id = auth.uid() and status = 'pending';
  if not found then perform private.fail('That request can''t be cancelled.'); end if;
end $$;

/** Bug report with a snapshot of who sent it (kept even if the account is later deleted). */
create or replace function public.report_bug(p_title text, p_description text, p_attachment_path text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_active(); p public.profiles; v_id uuid; v_class text;
begin
  if p_attachment_path is not null and p_attachment_path not like v_me::text || '/%' then
    perform private.forbid('Attachments must be uploaded to your own folder.');
  end if;
  select * into p from public.profiles where id = v_me;
  select t.display_name into v_class from public.batches b join public.terms t on t.id = b.current_term_id where b.id = p.batch_id;
  insert into public.bug_reports (student_id, reporter_name, reporter_email, reporter_class, title, description, attachment_path)
  values (v_me, p.full_name, p.email, coalesce(v_class, ''), btrim(p_title), btrim(p_description), p_attachment_path)
  returning id into v_id;
  perform private.notify(private.admin_ids(), 'bug_update', format('New bug report: %s', btrim(p_title)), null);
  perform private.log('bug.report', format('Reported "%s"', btrim(p_title)), 'bug_report', v_id::text, p.batch_id);
  return v_id;
end $$;

-- =============================================================================
-- Class reps (and admins)
-- =============================================================================

/**
 * Publish an assignment to the class's CURRENT semester.
 * p_data: { subject_id, title, description, category, priority, audience, assigned_on, due_at, attachment_url, faculty_name }
 * For audience 'selected', p_recipient_ids is re-checked: only active students of this class are kept.
 */
create or replace function public.publish_assignment(p_batch uuid, p_data jsonb, p_recipient_ids uuid[] default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_term uuid; v_subject public.subjects; v_id uuid; v_aud public.audience_type; v_count integer; v_title text;
begin
  perform private.require_cr_or_admin(p_batch);
  select current_term_id into v_term from public.batches where id = p_batch;
  if v_term is null then perform private.fail('This class has no current semester.'); end if;
  select * into v_subject from public.subjects where id = (p_data ->> 'subject_id')::uuid and term_id = v_term;
  if not found then perform private.fail('Choose a subject from this semester.'); end if;
  v_aud := coalesce(p_data ->> 'audience', 'class')::public.audience_type;
  v_title := btrim(p_data ->> 'title');

  insert into public.assignments (term_id, subject_id, title, description, category, priority, audience,
                                  assigned_on, due_at, attachment_url, faculty_name, created_by)
  values (v_term, v_subject.id, v_title, nullif(btrim(p_data ->> 'description'), ''),
          coalesce(p_data ->> 'category', 'assignment')::public.assignment_category,
          coalesce(p_data ->> 'priority', 'normal')::public.priority_level, v_aud,
          coalesce((p_data ->> 'assigned_on')::date, current_date), (p_data ->> 'due_at')::timestamptz,
          nullif(btrim(p_data ->> 'attachment_url'), ''), nullif(btrim(p_data ->> 'faculty_name'), ''), auth.uid())
  returning id into v_id;

  if v_aud = 'selected' then
    insert into public.assignment_recipients (assignment_id, student_id, added_by)
    select v_id, p.id, auth.uid() from public.profiles p
    where p.id = any (coalesce(p_recipient_ids, '{}')) and p.batch_id = p_batch and p.status = 'active'
    on conflict do nothing;
    get diagnostics v_count = row_count;
    if v_count = 0 then perform private.fail('Select at least one student from this class, or assign to the entire class.'); end if;
  end if;

  v_count := private.notify(array(select private.eligible_students(v_id)), 'assignment_new',
                            format('New %s work: %s', v_subject.name, v_title), null,
                            coalesce(p_data ->> 'priority', 'normal')::public.priority_level, v_id, v_term, p_batch);
  perform private.log('assignment.create', format('Published "%s" to %s students', v_title, v_count), 'assignment', v_id::text, p_batch);
  return v_id;
end $$;

/** Edit an assignment. Recipients get "Deadline changed" if due_at moved, otherwise "Updated". */
create or replace function public.update_assignment(p_assignment uuid, p_data jsonb, p_recipient_ids uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.assignments; v_batch uuid; v_new_due timestamptz; v_aud public.audience_type; v_count integer;
begin
  select * into a from public.assignments where id = p_assignment and deleted_at is null for update;
  if not found then perform private.fail('Assignment not found.'); end if;
  v_batch := private.term_batch(a.term_id);
  perform private.require_cr_or_admin(v_batch);
  if p_data ? 'subject_id' and not exists (select 1 from public.subjects where id = (p_data ->> 'subject_id')::uuid and term_id = a.term_id) then
    perform private.fail('Choose a subject from this semester.');
  end if;
  v_new_due := coalesce((p_data ->> 'due_at')::timestamptz, a.due_at);
  v_aud := coalesce((p_data ->> 'audience')::public.audience_type, a.audience);

  update public.assignments set
    subject_id     = coalesce((p_data ->> 'subject_id')::uuid, subject_id),
    title          = coalesce(btrim(p_data ->> 'title'), title),
    description    = case when p_data ? 'description' then nullif(btrim(p_data ->> 'description'), '') else description end,
    category       = coalesce((p_data ->> 'category')::public.assignment_category, category),
    priority       = coalesce((p_data ->> 'priority')::public.priority_level, priority),
    audience       = v_aud,
    assigned_on    = coalesce((p_data ->> 'assigned_on')::date, assigned_on),
    due_at         = v_new_due,
    attachment_url = case when p_data ? 'attachment_url' then nullif(btrim(p_data ->> 'attachment_url'), '') else attachment_url end,
    faculty_name   = case when p_data ? 'faculty_name' then nullif(btrim(p_data ->> 'faculty_name'), '') else faculty_name end
  where id = p_assignment;

  if v_aud = 'selected' and p_recipient_ids is not null then
    delete from public.assignment_recipients where assignment_id = p_assignment and not (student_id = any (p_recipient_ids));
    insert into public.assignment_recipients (assignment_id, student_id, added_by)
    select p_assignment, p.id, auth.uid() from public.profiles p
    where p.id = any (p_recipient_ids) and p.batch_id = v_batch and p.status = 'active'
    on conflict do nothing;
    if not exists (select 1 from public.assignment_recipients where assignment_id = p_assignment) then
      perform private.fail('Select at least one student from this class.');
    end if;
  elsif v_aud = 'class' then
    delete from public.assignment_recipients where assignment_id = p_assignment;
  end if;

  if v_new_due is distinct from a.due_at then
    v_count := private.notify(array(select private.eligible_students(p_assignment)), 'deadline_changed',
                              format('Deadline changed: %s', coalesce(btrim(p_data ->> 'title'), a.title)), null, a.priority, p_assignment, a.term_id, v_batch);
  else
    v_count := private.notify(array(select private.eligible_students(p_assignment)), 'assignment_updated',
                              format('Updated: %s', coalesce(btrim(p_data ->> 'title'), a.title)), null, a.priority, p_assignment, a.term_id, v_batch);
  end if;
  perform private.log('assignment.update', format('Updated "%s"', a.title), 'assignment', p_assignment::text, v_batch);
end $$;

/** Soft delete: hidden from everyone; the admin can restore it. */
create or replace function public.delete_assignment(p_assignment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.assignments; v_batch uuid;
begin
  select * into a from public.assignments where id = p_assignment and deleted_at is null;
  if not found then perform private.fail('Assignment not found.'); end if;
  v_batch := private.term_batch(a.term_id);
  perform private.require_cr_or_admin(v_batch);
  update public.assignments set deleted_at = now(), deleted_by = auth.uid() where id = p_assignment;
  perform private.log('assignment.delete', format('Deleted "%s"', a.title), 'assignment', p_assignment::text, v_batch);
end $$;

create or replace function public.restore_assignment(p_assignment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.assignments;
begin
  perform private.require_admin();
  update public.assignments set deleted_at = null, deleted_by = null where id = p_assignment and deleted_at is not null returning * into a;
  if not found then perform private.fail('Nothing to restore.'); end if;
  perform private.log('assignment.restore', format('Restored "%s"', a.title), 'assignment', p_assignment::text, private.term_batch(a.term_id));
end $$;

/**
 * Announcement / reminder from a CR (or admin) to the whole class (p_recipient_ids null)
 * or to selected students of that class. Never changes completion. Returns recipient count.
 */
create or replace function public.send_notification(p_batch uuid, p_title text, p_body text, p_priority public.priority_level default 'normal',
                                                    p_recipient_ids uuid[] default null, p_type public.notification_type default 'announcement',
                                                    p_assignment uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_count integer;
begin
  perform private.require_cr_or_admin(p_batch);
  if p_type not in ('announcement', 'reminder') then perform private.fail('Use announcement or reminder.'); end if;
  if char_length(btrim(p_title)) < 3 then perform private.fail('Add a title.'); end if;
  select array_agg(p.id) into v_ids from public.profiles p
  where p.batch_id = p_batch and p.status = 'active' and (p_recipient_ids is null or p.id = any (p_recipient_ids));
  if v_ids is null then perform private.fail('No students selected from this class.'); end if;
  v_count := private.notify(v_ids, p_type, btrim(p_title), btrim(p_body), p_priority, p_assignment,
                            (select current_term_id from public.batches where id = p_batch), p_batch);
  perform private.log('notification.send', format('Sent "%s" to %s students', btrim(p_title), v_count), 'notification', null, p_batch);
  return v_count;
end $$;

/** Class totals per assignment for a semester. Works even when the CR may not see individuals. */
create or replace function public.assignment_stats(p_term uuid)
returns table (assignment_id uuid, eligible integer, completed integer, missed integer, late integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_cr_or_admin(private.term_batch(p_term));
  return query
  select a.id,
         count(e.sid)::int,
         count(pr.student_id) filter (where pr.status = 'completed')::int,
         count(e.sid) filter (where coalesce(pr.status, 'pending') = 'pending' and a.due_at < now())::int,
         count(pr.student_id) filter (where pr.status = 'completed' and pr.completed_at > a.due_at)::int
  from public.assignments a
  left join lateral (select private.eligible_students(a.id) as sid) e on true
  left join public.assignment_progress pr on pr.assignment_id = a.id and pr.student_id = e.sid
  where a.term_id = p_term and a.deleted_at is null
  group by a.id;
end $$;

/**
 * Promote a class to its next semester in ONE transaction. Locks the class row so
 * two clicks can't both run; p_expected_term must still be current (stops double
 * promotion). No student rows are rewritten: the class simply points at a new term,
 * and the old term (assignments, progress, notes) stays as history.
 */
create or replace function public.promote_batch(p_batch uuid, p_expected_term uuid, p_academic_year text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.batches; t public.terms; v_new uuid; v_name text; v_count integer; v_promo uuid;
begin
  perform private.require_cr_or_admin(p_batch);
  select * into b from public.batches where id = p_batch for update;
  if b.current_term_id is distinct from p_expected_term then
    raise exception 'This class was just promoted. Refresh to see its current semester.' using errcode = '40001';
  end if;
  select * into t from public.terms where id = b.current_term_id;
  if t.semester >= b.max_semesters then perform private.fail('This class is already in its final semester.'); end if;
  v_name := replace(b.name_pattern, '{sem}', (t.semester + 1)::text);

  update public.terms set status = 'archived', ended_at = now() where id = t.id;
  insert into public.terms (batch_id, semester, academic_year, display_name)
  values (b.id, t.semester + 1, coalesce(nullif(btrim(p_academic_year), ''), t.academic_year), v_name) returning id into v_new;
  update public.batches set current_term_id = v_new where id = b.id;

  select count(*) into v_count from public.profiles where batch_id = b.id and status = 'active';
  insert into public.promotions (batch_id, from_term_id, to_term_id, from_semester, to_semester, from_name, to_name,
                                 initiated_by, initiated_by_label, student_count)
  values (b.id, t.id, v_new, t.semester, t.semester + 1, t.display_name, v_name, auth.uid(), private.actor_label(), v_count)
  returning id into v_promo;

  perform private.notify(array(select id from public.profiles where batch_id = b.id and status = 'active'), 'system',
                         format('Your class is now %s', v_name), format('%s is kept under Previous semesters.', t.display_name),
                         'normal', null, v_new, b.id);
  perform private.log('class.promote', format('Promoted %s to %s (%s students)', t.display_name, v_name, v_count), 'batch', b.id::text, b.id);
  return jsonb_build_object('promotion_id', v_promo, 'from', t.display_name, 'to', v_name, 'student_count', v_count, 'term_id', v_new);
end $$;

-- =============================================================================
-- Admin
-- =============================================================================

/** Reverse the latest promotion, only while the new semester is still empty. */
create or replace function public.revert_promotion(p_promotion uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.promotions; b public.batches; v_work integer; v_subj integer; v_mods integer;
begin
  perform private.require_admin();
  select * into p from public.promotions where id = p_promotion and reverted_at is null;
  if not found then perform private.fail('That promotion was already reversed.'); end if;
  select * into b from public.batches where id = p.batch_id for update;
  if b.current_term_id is distinct from p.to_term_id then perform private.fail('Only the latest promotion of a class can be reversed.'); end if;
  select count(*) into v_work from public.assignments where term_id = p.to_term_id;
  select count(*) into v_subj from public.subjects where term_id = p.to_term_id;
  select count(*) into v_mods from public.note_modules where term_id = p.to_term_id;
  if v_work + v_subj + v_mods > 0 then
    perform private.fail(format('%s already has %s assignment(s), %s subject(s) and %s note module(s). Remove them first so nothing is lost.',
                                p.to_name, v_work, v_subj, v_mods));
  end if;
  update public.batches set current_term_id = p.from_term_id where id = b.id;
  delete from public.terms where id = p.to_term_id;
  update public.terms set status = 'active', ended_at = null where id = p.from_term_id;
  update public.promotions set reverted_at = now(), reverted_by = auth.uid() where id = p.id;
  perform private.log('class.promote_revert', format('Reversed promotion %s → %s', p.from_name, p.to_name), 'batch', b.id::text, b.id);
end $$;

/** New class, starting at semester 1. */
create or replace function public.admin_create_batch(p_code text, p_label text, p_department text, p_admission_year integer,
                                                     p_name_pattern text, p_max_semesters integer, p_academic_year text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_batch uuid; v_term uuid;
begin
  perform private.require_admin();
  insert into public.batches (code, label, department, admission_year, name_pattern, max_semesters)
  values (upper(btrim(p_code)), btrim(p_label), btrim(p_department), p_admission_year, btrim(p_name_pattern), p_max_semesters)
  returning id into v_batch;
  insert into public.terms (batch_id, semester, academic_year, display_name)
  values (v_batch, 1, btrim(p_academic_year), replace(btrim(p_name_pattern), '{sem}', '1')) returning id into v_term;
  update public.batches set current_term_id = v_term where id = v_batch;
  perform private.log('class.create', format('Created class %s', btrim(p_label)), 'batch', v_batch::text, v_batch);
  return v_batch;
exception when unique_violation then
  perform private.fail('Another class already uses that code.');
end $$;

create or replace function public.admin_update_student(p_student uuid, p_full_name text, p_roll_no integer, p_admission_no text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_adm text := lower(nullif(btrim(p_admission_no), '')); v_err text;
begin
  perform private.require_admin();
  if v_adm is not null then
    v_err := private.check_admission(v_adm);
    if v_err is not null then perform private.fail(v_err); end if;
  end if;
  update public.profiles set full_name = btrim(p_full_name), roll_no = p_roll_no, admission_no = v_adm where id = p_student;
  if not found then perform private.fail('Student not found.'); end if;
  perform private.log('student.update', format('Updated %s''s details', btrim(p_full_name)), 'profile', p_student::text);
exception when unique_violation then
  perform private.fail('That roll number (in this class) or admission number is already used by another student.');
end $$;

/** Move a student between classes, keeping history. Ends any CR access for the old class. */
create or replace function private.move_student(p_student uuid, p_to_batch uuid, p_roll integer, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; v_from text; v_to text; v_revoked integer;
begin
  select * into p from public.profiles where id = p_student for update;
  if not found then perform private.fail('Student not found.'); end if;
  if p.batch_id = p_to_batch then perform private.fail('The student is already in that class.'); end if;
  if p_roll is not null and exists (select 1 from public.profiles where batch_id = p_to_batch and roll_no = p_roll) then
    perform private.fail(format('Roll number %s is already used in that class. Give them a different one.', p_roll));
  end if;
  select t.display_name into v_from from public.batches b join public.terms t on t.id = b.current_term_id where b.id = p.batch_id;
  select t.display_name into v_to from public.batches b join public.terms t on t.id = b.current_term_id where b.id = p_to_batch;

  update public.batch_memberships set left_at = now() where student_id = p_student and left_at is null;
  insert into public.batch_memberships (student_id, batch_id, reason, changed_by) values (p_student, p_to_batch, p_reason, auth.uid());
  update public.profiles set batch_id = p_to_batch, roll_no = p_roll where id = p_student;
  update public.class_reps set revoked_at = now(), revoked_by = auth.uid()
  where user_id = p_student and revoked_at is null and batch_id <> p_to_batch;
  get diagnostics v_revoked = row_count;

  perform private.notify(array[p_student], 'class_change', format('You''ve been moved to %s', coalesce(v_to, 'a new class')), null);
  perform private.log('class.move', format('Moved %s from %s to %s%s', p.full_name, coalesce(v_from, '—'), coalesce(v_to, '—'),
                      case when v_revoked > 0 then '; CR access ended' else '' end), 'profile', p_student::text, p_to_batch);
end $$;

create or replace function public.admin_move_student(p_student uuid, p_to_batch uuid, p_roll_no integer default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.move_student(p_student, p_to_batch, p_roll_no, 'admin_move');
end $$;

create or replace function public.decide_class_change(p_request uuid, p_approve boolean, p_response text default null, p_new_roll integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.class_change_requests; v_roll integer;
begin
  perform private.require_admin();
  select * into r from public.class_change_requests where id = p_request and status = 'pending' for update;
  if not found then perform private.fail('That request has already been handled.'); end if;
  if p_approve then
    select coalesce(p_new_roll, roll_no) into v_roll from public.profiles where id = r.student_id;
    perform private.move_student(r.student_id, r.to_batch_id, v_roll, 'class_change');
  end if;
  update public.class_change_requests
    set status = case when p_approve then 'approved'::public.request_status else 'rejected'::public.request_status end,
        admin_response = nullif(left(btrim(p_response), 300), ''), reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_request;
  if not p_approve then
    perform private.notify(array[r.student_id], 'class_change', 'Your class change request was not approved', p_response);
  end if;
  perform private.log(case when p_approve then 'class.approve' else 'class.reject' end,
                      format('%s a class change request', case when p_approve then 'Approved' else 'Rejected' end),
                      'class_change_request', p_request::text, r.to_batch_id);
end $$;

create or replace function public.set_account_status(p_student uuid, p_status public.account_status) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old public.account_status; v_name text;
begin
  perform private.require_admin();
  if p_student = auth.uid() then perform private.fail('You can''t change your own account status.'); end if;
  select status, full_name into v_old, v_name from public.profiles where id = p_student for update;
  if not found then perform private.fail('Student not found.'); end if;
  update public.profiles set status = p_status where id = p_student;
  if v_old = 'pending' and p_status = 'active' then
    perform private.notify(array[p_student], 'system', 'Your account has been approved. Welcome to NotCooked!', null);
  end if;
  perform private.log('account.' || p_status::text, format('Set %s''s account to %s', v_name, p_status), 'profile', p_student::text);
end $$;

create or replace function public.grant_cr(p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; v_id uuid;
begin
  perform private.require_admin();
  select * into p from public.profiles where id = p_user;
  if not found or p.status <> 'active' or p.batch_id is null then perform private.fail('Only active students in a class can be class reps.'); end if;
  insert into public.class_reps (user_id, batch_id, granted_by) values (p_user, p.batch_id, auth.uid()) returning id into v_id;
  perform private.notify(array[p_user], 'system', 'You''re now a class rep', 'You can publish assignments, notes and notifications for your class.');
  perform private.log('cr.grant', format('Granted CR access to %s', p.full_name), 'class_rep', v_id::text, p.batch_id);
  return v_id;
exception when unique_violation then
  perform private.fail('This student is already a class rep.');
end $$;

create or replace function public.revoke_cr(p_grant uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.class_reps; v_name text;
begin
  perform private.require_admin();
  update public.class_reps set revoked_at = now(), revoked_by = auth.uid() where id = p_grant and revoked_at is null returning * into g;
  if not found then perform private.fail('That CR access was already removed.'); end if;
  delete from public.cr_avatars where class_rep_id = p_grant;
  select full_name into v_name from public.profiles where id = g.user_id;
  perform private.log('cr.revoke', format('Revoked CR access from %s', v_name), 'class_rep', p_grant::text, g.batch_id);
end $$;

create or replace function public.set_cr_individual_access(p_grant uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.class_reps;
begin
  perform private.require_admin();
  update public.class_reps set can_view_individual = p_value where id = p_grant and revoked_at is null returning * into g;
  if not found then perform private.fail('CR access not found.'); end if;
  perform private.log('cr.permission', format('%s individual progress for a CR', case when p_value then 'Allowed' else 'Stopped' end),
                      'class_rep', p_grant::text, g.batch_id);
end $$;

create or replace function public.update_bug(p_bug uuid, p_status public.bug_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bug_reports;
begin
  perform private.require_admin();
  update public.bug_reports set status = p_status, admin_note = nullif(btrim(p_note), '') where id = p_bug returning * into b;
  if not found then perform private.fail('Report not found.'); end if;
  if b.student_id is not null then
    perform private.notify(array[b.student_id], 'bug_update', format('Your bug report "%s" is now %s', b.title, p_status), b.admin_note);
  end if;
  perform private.log('bug.update', format('Marked bug "%s" as %s', b.title, p_status), 'bug_report', p_bug::text);
end $$;

create or replace function public.admin_notify_student(p_student uuid, p_title text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if private.notify(array[p_student], 'announcement', btrim(p_title), btrim(p_body)) = 0 then perform private.fail('Student not found.'); end if;
  perform private.log('notification.send', format('Sent "%s" to one student', btrim(p_title)), 'profile', p_student::text);
end $$;

/**
 * Step 1 of deleting an account (step 2 is the server deleting the auth user with
 * the secret key, which cascades to the profile, progress and notifications).
 * Ends CR access and writes the audit entry with a name/email snapshot.
 */
create or replace function public.prepare_account_deletion(p_student uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  perform private.require_admin();
  if p_student = auth.uid() then perform private.fail('You can''t delete your own account.'); end if;
  select * into p from public.profiles where id = p_student;
  if not found then perform private.fail('Student not found.'); end if;
  update public.class_reps set revoked_at = now(), revoked_by = auth.uid() where user_id = p_student and revoked_at is null;
  perform private.log('account.delete', format('Deleted the account of %s (%s); audit records kept', p.full_name, p.email), 'profile', p_student::text, p.batch_id);
  return p.email;
end $$;

-- ---------- Settings audit + safety triggers --------------------------------
create or replace function private.audit_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.log(tg_table_name || '.' || lower(tg_op), format('Changed %s', replace(tg_table_name, '_', ' ')), tg_table_name);
  return coalesce(new, old);
end $$;
create trigger audit_app_settings after update on public.app_settings for each row execute function private.audit_settings();
create trigger audit_branches after insert or update or delete on public.branches for each row execute function private.audit_settings();
create trigger audit_meme_levels after insert or update or delete on public.meme_levels for each row execute function private.audit_settings();
create trigger audit_cr_avatars after insert or update or delete on public.cr_avatars for each row execute function private.audit_settings();

-- Branch codes students already use can be switched off, not deleted.
create or replace function private.guard_branch_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where admission_no ~ ('^[a-z]+[0-9]{2}' || old.code || '[0-9]+$')) then
    raise exception 'Students already use branch code %. Switch it off instead.', upper(old.code) using errcode = 'P0001';
  end if;
  return old;
end $$;
create trigger branches_guard_delete before delete on public.branches for each row execute function private.guard_branch_delete();

-- ---------- Scheduled jobs (wired up in 0005_cron.sql) -----------------------
/** 08:00 daily: "X is due tomorrow" for students who still have it pending. Never sent twice. */
create or replace function private.notify_due_tomorrow() returns integer
language plpgsql security definer set search_path = '' as $$
declare a record; v_tz text; v_total integer := 0;
begin
  select timezone into v_tz from public.app_settings where id = 1;
  for a in
    select x.* from public.assignments x
    join public.batches b on b.current_term_id = x.term_id
    where x.deleted_at is null
      and (x.due_at at time zone v_tz)::date = (now() at time zone v_tz)::date + 1
      and not exists (select 1 from public.notifications n where n.assignment_id = x.id and n.type = 'due_tomorrow')
  loop
    v_total := v_total + private.notify(
      array(select e from private.eligible_students(a.id) e
            where not exists (select 1 from public.assignment_progress p where p.assignment_id = a.id and p.student_id = e and p.status = 'completed')),
      'due_tomorrow', format('%s is due tomorrow', a.title), null, a.priority, a.id, a.term_id, null);
  end loop;
  return v_total;
end $$;

/** 03:00 daily: remove sign-ups that never entered their code (older than 24 h). */
create or replace function private.cleanup_unconfirmed_users() returns integer
language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  delete from auth.users where email_confirmed_at is null and created_at < now() - interval '24 hours';
  get diagnostics v = row_count;
  return v;
end $$;

-- ---------- Who may call what ------------------------------------------------
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;   -- helpers used inside RLS policies

-- Signed-in users (each function checks the caller's role itself)
grant execute on function
  public.update_my_profile(text, integer), public.set_my_theme(text),
  public.set_completion(uuid, boolean, boolean, integer), public.mark_notifications_read(uuid[]),
  public.request_class_change(uuid, text), public.cancel_class_change(uuid), public.report_bug(text, text, text),
  public.publish_assignment(uuid, jsonb, uuid[]), public.update_assignment(uuid, jsonb, uuid[]), public.delete_assignment(uuid),
  public.restore_assignment(uuid),
  public.send_notification(uuid, text, text, public.priority_level, uuid[], public.notification_type, uuid),
  public.assignment_stats(uuid), public.promote_batch(uuid, uuid, text), public.revert_promotion(uuid),
  public.admin_create_batch(text, text, text, integer, text, integer, text), public.admin_update_student(uuid, text, integer, text),
  public.admin_move_student(uuid, uuid, integer), public.decide_class_change(uuid, boolean, text, integer),
  public.set_account_status(uuid, public.account_status), public.grant_cr(uuid), public.revoke_cr(uuid),
  public.set_cr_individual_access(uuid, boolean), public.update_bug(uuid, public.bug_status, text),
  public.admin_notify_student(uuid, text, text), public.prepare_account_deletion(uuid)
to authenticated;

-- Signed-out sign-up page
grant execute on function public.public_signup_config() to anon, authenticated;

-- Server only (secret key)
revoke execute on function public.signup_precheck(uuid, integer, text), public.auth_throttle(text, text, text) from authenticated;
grant execute on function public.signup_precheck(uuid, integer, text), public.auth_throttle(text, text, text) to service_role;

-- Supabase Auth only
revoke execute on function public.hook_before_user_created(jsonb) from authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
