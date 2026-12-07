-- =============================================================================
-- NotCooked · 0001 · Schema: types, tables, relationships, constraints, indexes
-- Design: docs/architecture.md §4. Apply in order with `supabase db push`.
-- =============================================================================

-- Internal helpers live in `private` (not exposed through the Supabase API).
create schema if not exists private;

-- ---------- Enumerations ----------------------------------------------------
create type public.user_role           as enum ('student', 'admin');
create type public.account_status      as enum ('pending', 'active', 'suspended');
create type public.term_status         as enum ('active', 'archived');
create type public.assignment_category as enum ('assignment', 'tutorial', 'homework', 'self_study', 'lab', 'other');
create type public.priority_level      as enum ('normal', 'important', 'urgent');
create type public.audience_type       as enum ('class', 'selected');
create type public.progress_status     as enum ('pending', 'completed');
create type public.notification_type   as enum ('assignment_new', 'assignment_updated', 'deadline_changed', 'due_tomorrow',
                                                'reminder', 'announcement', 'class_change', 'bug_update', 'system');
create type public.request_status      as enum ('pending', 'approved', 'rejected', 'cancelled');
create type public.bug_status          as enum ('pending', 'reviewing', 'resolved', 'rejected');

-- ---------- Platform settings (exactly one row) ------------------------------
create table public.app_settings (
  id                     smallint primary key default 1 check (id = 1),
  require_approval       boolean  not null default false,
  email_domain           text     not null default 'mace.ac.in' check (email_domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'),
  admission_prefixes     text[]   not null default array['b'],
  admission_serial_min   smallint not null default 1 check (admission_serial_min between 1 and 8),
  admission_serial_max   smallint not null default 4 check (admission_serial_max between 1 and 8),
  admin_instagram        text     not null default '' check (admin_instagram ~ '^[A-Za-z0-9._]{0,30}$'),
  timezone               text     not null default 'Asia/Kolkata',
  meme_enabled           boolean  not null default true,
  meme_auto_enabled      boolean  not null default true,
  meme_auto_threshold    smallint not null default 4 check (meme_auto_threshold >= 1),
  meme_auto_window_hours smallint not null default 48 check (meme_auto_window_hours between 1 and 168),
  updated_at             timestamptz not null default now(),
  updated_by             uuid,
  check (admission_serial_min <= admission_serial_max)
);

-- Branch codes used in admission numbers (b26CO152). Managed in Admin → Settings.
create table public.branches (
  code       text primary key check (code ~ '^[a-z]{2,4}$'),
  name       text not null check (char_length(name) between 3 and 120),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Classes: batch (people) × term (semester) ----------------------
create table public.batches (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique check (code ~ '^[A-Z0-9]{2,8}$'),
  label            text not null check (char_length(label) between 2 and 20),
  department       text not null check (char_length(department) between 2 and 60),
  admission_year   smallint not null check (admission_year between 2000 and 2100),
  name_pattern     text not null check (position('{sem}' in name_pattern) > 0),
  max_semesters    smallint not null default 8 check (max_semesters between 1 and 12),
  current_term_id  uuid,               -- FK added below (circular)
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);

create table public.terms (
  id            uuid primary key default gen_random_uuid(),
  batch_id      uuid not null references public.batches(id) on delete cascade,
  semester      smallint not null check (semester >= 1),
  academic_year text not null check (char_length(academic_year) between 4 and 12),
  display_name  text not null,          -- rendered from the batch pattern, e.g. S2DSB
  status        public.term_status not null default 'active',
  started_at    timestamptz not null default now(),
  ended_at      timestamptz,
  unique (batch_id, semester)
);
create unique index terms_one_active_per_batch on public.terms (batch_id) where status = 'active';

alter table public.batches
  add constraint batches_current_term_fk foreign key (current_term_id)
  references public.terms(id) on delete set null deferrable initially deferred;

create table public.subjects (
  id         uuid primary key default gen_random_uuid(),
  term_id    uuid not null references public.terms(id) on delete cascade,
  name       text not null check (char_length(name) between 2 and 80),
  code       text not null check (code ~ '^[A-Z0-9]{2,12}$'),
  created_at timestamptz not null default now(),
  unique (term_id, code)
);

-- ---------- People ----------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null unique check (email = lower(email)),
  full_name    text not null check (char_length(full_name) between 2 and 80),
  admission_no text unique check (admission_no is null or admission_no ~ '^[a-z]+[0-9]{2}[a-z]+[0-9]+$'),
  roll_no      smallint check (roll_no between 1 and 999),
  batch_id     uuid references public.batches(id) on delete set null,
  role         public.user_role not null default 'student',
  status       public.account_status not null default 'active',
  theme        text not null default 'system' check (theme in ('light', 'dark', 'system')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (batch_id, roll_no)
);
create index profiles_batch_idx on public.profiles (batch_id);

-- History of which class a student was in, and when.
create table public.batch_memberships (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  batch_id   uuid not null references public.batches(id) on delete cascade,
  joined_at  timestamptz not null default now(),
  left_at    timestamptz,
  reason     text not null check (reason in ('signup', 'class_change', 'admin_move')),
  changed_by uuid references public.profiles(id) on delete set null
);
create unique index memberships_one_open on public.batch_memberships (student_id) where left_at is null;

-- CR access: granted per class by the admin. Never a role value.
create table public.class_reps (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles(id) on delete cascade,
  batch_id            uuid not null references public.batches(id) on delete cascade,
  can_view_individual boolean not null default false,
  granted_by          uuid references public.profiles(id) on delete set null,
  granted_at          timestamptz not null default now(),
  revoked_by          uuid references public.profiles(id) on delete set null,
  revoked_at          timestamptz
);
create unique index class_reps_one_active on public.class_reps (user_id, batch_id) where revoked_at is null;
create index class_reps_batch_idx on public.class_reps (batch_id) where revoked_at is null;

-- ---------- Assignments and per-student progress ----------------------------
create table public.assignments (
  id             uuid primary key default gen_random_uuid(),
  term_id        uuid not null references public.terms(id) on delete cascade,
  subject_id     uuid not null references public.subjects(id) on delete restrict,
  title          text not null check (char_length(title) between 3 and 150),
  description    text check (char_length(description) <= 5000),
  category       public.assignment_category not null default 'assignment',
  priority       public.priority_level not null default 'normal',
  audience       public.audience_type not null default 'class',
  assigned_on    date not null default current_date,
  due_at         timestamptz not null,
  attachment_url text check (attachment_url is null or attachment_url ~* '^https?://'),
  faculty_name   text check (char_length(faculty_name) <= 80),
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  deleted_by     uuid references public.profiles(id) on delete set null
);
create index assignments_term_due_idx on public.assignments (term_id, due_at) where deleted_at is null;

-- Only for audience = 'selected'. The primary key makes duplicate recipients impossible.
create table public.assignment_recipients (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id    uuid not null references public.profiles(id) on delete cascade,
  added_by      uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
create index recipients_student_idx on public.assignment_recipients (student_id);

-- One row per (assignment, student), created on first tick. No row = pending.
create table public.assignment_progress (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id    uuid not null references public.profiles(id) on delete cascade,
  status        public.progress_status not null default 'pending',
  completed_at  timestamptz,
  updated_at    timestamptz not null default now(),
  version       integer not null default 1,
  primary key (assignment_id, student_id),
  check ((status = 'completed') = (completed_at is not null))
);
create index progress_student_idx on public.assignment_progress (student_id);

-- ---------- Notifications (message once, one row per recipient) ------------
create table public.notifications (
  id              uuid primary key default gen_random_uuid(),
  sender_id       uuid references public.profiles(id) on delete set null,
  sender_label    text,                                 -- name snapshot, e.g. "Anjali S (CR)"
  sender_grant_id uuid references public.class_reps(id) on delete set null,
  term_id         uuid references public.terms(id) on delete set null,
  type            public.notification_type not null,
  title           text not null check (char_length(title) between 1 and 200),
  body            text check (char_length(body) <= 1000),
  priority        public.priority_level not null default 'normal',
  assignment_id   uuid references public.assignments(id) on delete set null,
  created_at      timestamptz not null default now()
);

create table public.notification_recipients (
  notification_id uuid not null references public.notifications(id) on delete cascade,
  recipient_id    uuid not null references public.profiles(id) on delete cascade,
  read_at         timestamptz,
  created_at      timestamptz not null default now(),
  primary key (notification_id, recipient_id)
);
create index notif_recipient_idx on public.notification_recipients (recipient_id, read_at);

-- ---------- Notes (Google Drive links) -------------------------------------
create table public.note_modules (
  id         uuid primary key default gen_random_uuid(),
  term_id    uuid not null references public.terms(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete cascade,   -- null = Extra notes
  name       text not null check (char_length(name) between 1 and 60),
  position   integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index note_modules_unique_name
  on public.note_modules (term_id, coalesce(subject_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

create table public.notes (
  id          uuid primary key default gen_random_uuid(),
  module_id   uuid not null references public.note_modules(id) on delete cascade,
  title       text not null check (char_length(title) between 2 and 120),
  description text check (char_length(description) <= 300),
  drive_url   text not null check (drive_url ~ '^https://(drive|docs)\.google\.com/'),
  position    integer not null default 0,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index notes_module_idx on public.notes (module_id);

-- ---------- Requests, bugs, promotions --------------------------------------
create table public.class_change_requests (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references public.profiles(id) on delete cascade,
  from_batch_id  uuid references public.batches(id) on delete set null,
  to_batch_id    uuid not null references public.batches(id) on delete cascade,
  reason         text check (char_length(reason) <= 300),
  status         public.request_status not null default 'pending',
  admin_response text check (char_length(admin_response) <= 300),
  reviewed_by    uuid references public.profiles(id) on delete set null,
  reviewed_at    timestamptz,
  created_at     timestamptz not null default now()
);
create unique index class_requests_one_pending on public.class_change_requests (student_id) where status = 'pending';

create table public.bug_reports (
  id              uuid primary key default gen_random_uuid(),
  student_id      uuid references public.profiles(id) on delete set null,
  reporter_name   text not null,
  reporter_email  text not null,
  reporter_class  text not null default '',
  title           text not null check (char_length(title) between 5 and 120),
  description     text not null check (char_length(description) between 10 and 2000),
  attachment_path text,
  status          public.bug_status not null default 'pending',
  admin_note      text check (char_length(admin_note) <= 1000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.promotions (
  id             uuid primary key default gen_random_uuid(),
  batch_id       uuid not null references public.batches(id) on delete cascade,
  from_term_id   uuid references public.terms(id) on delete set null,
  to_term_id     uuid references public.terms(id) on delete set null,
  from_semester  smallint not null,
  to_semester    smallint not null,
  from_name      text not null,
  to_name        text not null,
  initiated_by   uuid references public.profiles(id) on delete set null,
  initiated_by_label text not null,
  student_count  integer not null,
  created_at     timestamptz not null default now(),
  reverted_at    timestamptz,
  reverted_by    uuid references public.profiles(id) on delete set null
);

-- ---------- Admin-managed media ----------------------------------------------
create table public.cr_avatars (
  class_rep_id uuid primary key references public.class_reps(id) on delete cascade,
  image_path   text not null,   -- cr-avatars bucket: {batch_id}/{class_rep_id}.png
  uploaded_by  uuid references public.profiles(id) on delete set null,
  updated_at   timestamptz not null default now()
);

create table public.meme_levels (
  id          uuid primary key default gen_random_uuid(),
  min_pending integer not null check (min_pending >= 0),
  max_pending integer check (max_pending is null or max_pending >= min_pending),
  label       text not null check (char_length(label) between 1 and 40),
  image_path  text,             -- memes bucket
  is_default  boolean not null default false,
  position    integer not null default 0
);
create unique index meme_levels_one_default on public.meme_levels (is_default) where is_default;

-- ---------- Audit & rate limiting --------------------------------------------
create table public.activity_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles(id) on delete set null,
  actor_label text not null,        -- name/email snapshot, kept after account deletion
  action      text not null,        -- e.g. cr.grant, class.promote
  target_type text,
  target_id   text,
  batch_id    uuid references public.batches(id) on delete set null,
  summary     text not null,
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index activity_logs_created_idx on public.activity_logs (created_at desc);

-- Per-email limits for sign-up / reset codes. Server-only (no client policies).
create table public.auth_throttle (
  email           text not null,
  kind            text not null check (kind in ('signup', 'reset')),
  send_count      integer not null default 0,
  window_start    timestamptz not null default now(),
  last_sent_at    timestamptz,
  verify_failures integer not null default 0,
  locked_until    timestamptz,
  primary key (email, kind)
);

-- Keep updated_at fresh.
create or replace function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create trigger profiles_touch    before update on public.profiles    for each row execute function private.touch_updated_at();
create trigger assignments_touch before update on public.assignments for each row execute function private.touch_updated_at();
create trigger notes_touch       before update on public.notes       for each row execute function private.touch_updated_at();
create trigger bugs_touch        before update on public.bug_reports for each row execute function private.touch_updated_at();
