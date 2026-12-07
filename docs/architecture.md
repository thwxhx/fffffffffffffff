# NotCooked — Stage 1: Product Architecture

Status: **approved 2026-12-01 with all recommended defaults (D1–D14).** Stage 2 (design + frontend) signed off as complete 2026-12-02; see `docs/status-report.md`. Email rule changed 2026-12-02: domain only; admission number is a separate optional field validated against configurable branch codes.

Sign-in code: `lib/auth/actions.ts` (server actions), `lib/auth/config.ts`, `proxy.ts`, `lib/supabase/*`. Setup steps: `docs/stage3-checklist.md`.
Every decision marked **[D#]** has a recommended default; see section 11 for the list to approve or change.

---

## 1. What we're building, in one paragraph

A private academic task tracker for one college (MACE). Each student belongs to a **batch** (e.g. DS-B) that moves through **semesters** (S1 → S8). CRs publish assignments, notes and reminders to their batch (or to selected students). Every student has their own private completion state. The admin (you) controls people, classes, roles, settings and has a full audit trail. Security lives in the database (Supabase Row Level Security), not in hidden buttons.

---

## 2. Conflicts and ambiguities found in the spec

| # | Where | Conflict / gap | Resolution I propose |
|---|---|---|---|
| 1 | Colour | Original prompt gives a muted sage palette (`#526B5D`); the later visual-direction prompt gives a brighter green palette (`#009B72`) and a dark palette. | Use the **later** palette (it matches the logo and the reference dashboard). **[D11]** |
| 2 | Layout | "Avoid excessive cards" vs. the reference dashboard, which uses tinted stat tiles and a right-hand poster card. | Follow the reference as the layout target, but keep cards only where the reference has them; task lists, tables and detail pages stay flat with hairline separators. |
| 3 | Class vs semester | "Students can't change their class" + "promotion updates every student's class" + "preserve history" pull in different directions if a class is a single row. | Split **batch** (permanent group of people) from **term** (batch × semester). Promotion advances the batch's current term; no student row is rewritten. **[D2]** |
| 4 | Roll number | Required and unique per class, but the signup form in the spec has no roll-number field. Range selection (1–10, 20–30) needs it to be numeric. | Add **Roll number** to signup; store as an integer, unique within a batch. **[D3]** |
| 5 | OTP signup | "Prevent account creation before verification" vs. "prefer Supabase native OTP". Supabase creates an *unconfirmed* auth row at sign-up. | Unconfirmed users can't log in and get **no profile** until the code is verified; a nightly job deletes unconfirmed sign-ups older than 24 h. Explained in §6. |
| 6 | Progress rows | "Create progress records for every student" vs. "new students automatically get active assignments" vs. "no duplicates". Pre-creating rows breaks when people join/move. | Progress rows are created **on first action**; "no row" means pending. Eligibility is computed, so late joiners are correct automatically. **[D4]** |
| 7 | Late joiners | Should a student who joins mid-semester see assignments that were already past due? | They see class-wide assignments **due after they joined**; older ones don't count as overdue against them. **[D9]** |
| 8 | Meme status | Manual button uses overall pending count; auto-reveal uses 48 h count. Which count picks the *image* in auto mode? | Image is always picked by the **overall** pending count (same meme either way); the 48 h count only decides whether it opens automatically. **[D10]** |
| 9 | Late completion | Can a student tick an assignment after its deadline? | Yes, stored with `completed_at`; shown as "completed late" to CR stats. **[D8]** |
| 10 | CR scope | Can a CR manage a batch other than their own? Can they add subjects? | CR rights are granted **per batch** (their own). CRs may manage subjects for their batch's current semester, otherwise they're blocked after every promotion until you add subjects. **[D6, D7]** |
| 11 | Promotion approval | Spec mentions both "initiated by" and "approved/executed by". | CR promotes directly; admin sees history and can revert. Option to require admin approval instead. **[D5]** |
| 12 | Password reset | Not mentioned anywhere. | Add "Forgot password" using the same 6-digit email code flow (Supabase recovery OTP). |
| 13 | Deadline-tomorrow notices | The notification examples include "Physics deadline is tomorrow", but nothing schedules it. | A daily scheduled job (pg_cron, 8:00 IST) notifies students who still have that task pending. |
| 14 | ClassFlow | Screenshot shows an existing app, but there is no code in this folder. | **[D1]** — tell me if there's an existing repo/Supabase project to reuse. Default: fresh build. |

---

## 3. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 16 (App Router) + TypeScript**, Cache Components off | Server components + server actions keep privileged work on the server; first-class on Vercel. Cache Components is disabled because almost every page is per-user and live. |
| Styling | **Tailwind CSS v4** with CSS-variable design tokens | One token file drives light + dark. |
| Data/Auth | **Supabase** (Postgres, Auth, RLS, Storage, Realtime, pg_cron) via `@supabase/ssr` | As specified. |
| Icons | **lucide-react** | As specified. |
| Validation | **zod** (shared by forms and server actions) | Same rules on client and server. |
| Theme | Own ~40-line provider + inline `<head>` script (`components/theme-provider.tsx`) | Light / dark / system without a wrong-theme flash; replaced next-themes, which triggers a React 19 script warning. |
| Dates | **date-fns** + `Intl` | Small; timezone formatting through `Intl`. |
| Font | **Inter** via `next/font` (self-hosted, no layout shift) | |
| Charts | None at first. Progress bars and the small completion chart are plain SVG. | Avoids a heavy dependency. |
| Email | **Brevo SMTP** plugged into Supabase Auth's custom SMTP setting | Credentials live only in the Supabase dashboard. |

No other runtime dependencies planned.

---

## 4. Data model

### 4.1 Relationship sketch

```
auth.users 1─1 profiles ─┬─ batch_id ──▶ batches 1─* terms 1─* subjects
                         │                  │           │
                         │                  │           ├─* assignments ─┬─* assignment_recipients ─▶ profiles
                         │                  │           │                └─* assignment_progress ───▶ profiles
                         │                  │           └─* note_modules 1─* notes
                         │                  ├─* class_reps (user × batch grants)
                         │                  ├─* promotions (history of term changes)
                         │                  └─* batch_memberships (who was in which batch, when)
                         ├─* notification_recipients *─1 notifications
                         ├─* class_change_requests
                         └─* bug_reports
app_settings · branches · meme_levels · cr_avatars · activity_logs · auth_throttle
```

### 4.2 Core idea: batch vs term

- **batch** = the group of people. "DS-B, admitted 2026". Permanent. Has a naming pattern, e.g. `S{sem}DSB`.
- **term** = that batch in one semester: S1DSB, S2DSB… Assignments, subjects and notes belong to a **term**.
- `batches.current_term_id` points at the active semester.
- **Promotion** = create the next term (S2DSB), point the batch at it, archive S1DSB. One row changes; zero student rows change. Every student "moves" instantly and atomically, and all S1 assignments, notes, progress and notifications stay attached to S1DSB as history.
- Different batches promote independently. Semester numbers aren't hard-coded anywhere (up to `batches.max_semesters`, default 8).
- What the UI calls "class" (S2DSB) is always `terms.display_name`, read from the database.

### 4.3 Tables

Conventions: `uuid` primary keys, `created_at timestamptz default now()`, enum-like columns as Postgres enums or `check` constraints, all foreign keys indexed.

**profiles** — one per verified student/admin
`id (= auth.users.id)`, `email (lowercase, unique)`, `admission_no` (optional, separate field, unique when set, validated against `branches`), `full_name`, `roll_no int`, `batch_id → batches`, `role ('student' | 'admin')`, `status ('pending' | 'active' | 'suspended')`, `theme ('light'|'dark'|'system')`, `created_at`, `updated_at`
Unique `(batch_id, roll_no)`. CR is **not** a role value; see `class_reps`.

**batches**
`id`, `code` ("DSB"), `label` ("DS-B"), `department`, `admission_year`, `name_pattern` ("S{sem}DSB"), `max_semesters`, `current_term_id → terms`, `is_active`

**terms**
`id`, `batch_id`, `semester int`, `academic_year` ("2026–27"), `display_name` (rendered from pattern at creation), `status ('active'|'archived')`, `started_at`, `ended_at`
Unique `(batch_id, semester)`; partial unique: one `active` term per batch.

**subjects**
`id`, `term_id`, `name`, `code`, `faculty_name` (optional default). Unique `(term_id, code)`.

**batch_memberships** — history of which batch a student was in
`id`, `student_id`, `batch_id`, `joined_at`, `left_at`, `reason ('signup'|'class_change'|'admin_move')`, `changed_by`
Partial unique: one open membership per student.

**class_reps** — CR grants
`id`, `user_id`, `batch_id`, `can_view_individual_progress bool default false`, `granted_by`, `granted_at`, `revoked_by`, `revoked_at`
Partial unique: one active grant per (user, batch). Multiple CRs per batch allowed.

**assignments**
`id`, `term_id`, `subject_id`, `title`, `description`, `category ('assignment'|'tutorial'|'homework'|'self_study'|'lab'|'other')`, `priority ('normal'|'important'|'urgent')`, `audience ('class'|'selected')`, `assigned_on date`, `due_at timestamptz`, `attachment_url`, `faculty_name`, `created_by`, `updated_at`, `deleted_at`, `deleted_by`
Index `(term_id, due_at) where deleted_at is null`. Deletes are **soft** (hidden from everyone, restorable by admin, audit kept).

**assignment_recipients** — only for `audience = 'selected'`
`assignment_id`, `student_id`, `added_by`, `created_at` — primary key `(assignment_id, student_id)` makes duplicates impossible even when ranges overlap.

**assignment_progress** — one row per (assignment, student), created on first action
`assignment_id`, `student_id`, `status ('pending'|'completed')`, `completed_at`, `updated_at`, `version int` — primary key `(assignment_id, student_id)`.

**notifications** — the message itself (written once)
`id`, `sender_id (null = system)`, `term_id`, `type ('assignment_new'|'assignment_updated'|'deadline_changed'|'due_tomorrow'|'reminder'|'announcement'|'class_change'|'bug_update'|'system')`, `title`, `body`, `priority`, `assignment_id`, `created_at`

**notification_recipients** — one row per recipient, own read state
`notification_id`, `recipient_id`, `read_at`, `created_at` — primary key `(notification_id, recipient_id)`, index `(recipient_id, read_at)`.
Splitting message from recipients avoids copying the same text 70 times and keeps read/unread fully independent. A future `notification_deliveries (recipient row × channel 'email', status, sent_at)` table plugs in email without changing anything else.

**note_modules**
`id`, `term_id`, `subject_id (null = Extra Notes)`, `name` ("Module 1", "Additional Resources"), `position`, `created_by`

**notes**
`id`, `module_id`, `title`, `description`, `drive_url`, `position`, `created_by`, `updated_at`, `deleted_at`
`drive_url` has a database `check`: must be `https://drive.google.com/...` or `https://docs.google.com/...`.

**class_change_requests**
`id`, `student_id`, `from_batch_id`, `to_batch_id`, `reason`, `status ('pending'|'approved'|'rejected'|'cancelled')`, `admin_response`, `reviewed_by`, `reviewed_at`, `created_at`
Partial unique: one `pending` request per student.

**bug_reports**
`id`, `student_id (set null on delete)`, snapshot `reporter_name`, `reporter_email`, `reporter_class`, `title`, `description`, `attachment_path`, `status ('pending'|'reviewing'|'resolved'|'rejected')`, `admin_note`, `created_at`, `updated_at`

**promotions**
`id`, `batch_id`, `from_term_id`, `to_term_id`, `from_semester`, `to_semester`, `from_name`, `to_name`, `initiated_by`, `executed_by`, `student_count`, `created_at`, `reverted_at`, `reverted_by`

**cr_avatars**
`id`, `class_rep_id → class_reps`, `image_path`, `uploaded_by`, `updated_at`. Tied to the CR *grant* (user + batch), not a display name.

**meme_levels**
`id`, `min_pending`, `max_pending (null = and above)`, `label`, `image_path`, `is_default`, `position`

**branches** — admission-number branch codes, managed in Admin → Settings
`code` (pk, lowercase, e.g. `co`), `name` ("Computer Science and Engineering (Data Science)"), `active` (accepted at sign-up). Codes in use can be switched off, not deleted.

**app_settings** — key/value, editable in Admin → Settings without redeploying
`registration_requires_approval`, `email_domain` ("mace.ac.in"), `admission_prefixes` (["b"]), `admission_serial_digits` ({min: 1, max: 4}), `admin_instagram` (for `https://ig.me/m/<username>`), `timezone` ("Asia/Kolkata"), `meme_enabled`, `meme_auto_enabled`, `meme_auto_threshold` (4), `meme_auto_window_hours` (48)

**activity_logs** — append-only
`id`, `actor_id (set null on delete)`, `actor_label` (name/email snapshot), `action`, `target_type`, `target_id`, `batch_id`, `metadata jsonb`, `created_at`. Written only by database functions/triggers; admin read-only; nobody can update or delete.

**auth_throttle** — server-only, used through the `auth_throttle(email, kind, action)` function
`email`, `kind` ('signup'|'reset'), `send_count`, `window_start`, `last_sent_at`, `verify_failures`, `locked_until`

---

## 5. Access control model

### 5.1 Three layers

1. **Postgres RLS on every table** — the real security boundary. Even with the public anon key and a hand-written API request, a user only gets rows the policies allow.
2. **Database functions (RPCs)** for every privileged or multi-step operation (publish assignment, toggle completion, promote, approve class change, grant CR…). Each one re-checks the caller's rights inside and runs in one transaction.
3. **Next.js server actions** for the few things that need the Supabase **service-role key** (deleting an auth user, the OTP throttle). That key is a server-only environment variable and never reaches the browser.

Route guards in Next.js middleware (`/cr/*`, `/admin/*`) are for UX only — they redirect early, but nothing depends on them.

### 5.2 Why roles are checked live, not stored in the login token

Supabase can put a role inside the user's JWT, but that token lives up to an hour — a revoked CR would keep powers until it refreshes (breaks Scenario 7). Instead, policies call small helper functions that read the tables on every request:

- `is_admin()` → `profiles.role = 'admin'`
- `my_batch()` → the caller's `profiles.batch_id`
- `is_cr_of(batch)` → an active, un-revoked `class_reps` row
- `can_view_assignment(a)` → admin, **or** CR of that batch, **or** (not deleted **and** term belongs to my batch **and** (audience = class and due after I joined **or** I'm in `assignment_recipients`))

Revoking a CR or moving a student takes effect on their very next click.

### 5.3 Who can do what (enforced in SQL)

| Data | Student | CR (own batch) | Admin |
|---|---|---|---|
| Own profile: name, roll no, theme | edit (via RPC that validates roll no) | same | edit anyone |
| Own email, batch, role, status | read only | read only | edit |
| Assignments | read those `can_view_assignment` allows | create/edit/delete in own batch's current term | all |
| Own progress | read/update via RPC only | same | read all |
| Others' progress | never | class totals; individual only if `can_view_individual_progress` | all |
| Notifications | own recipient rows only | send to own batch | send to anyone |
| Notes | read own batch | manage own batch | all |
| Class change requests | create/cancel own | – | approve/reject |
| Bug reports + attachment | own only | own only | all |
| CR grants, promotions revert, deletions, settings | – | promote own batch only | all |

Column-level protection: students get `UPDATE` permission only on `full_name`, `roll_no`, `theme`, through an RPC. A trigger additionally rejects any change to `role`, `batch_id`, `email`, `status` unless `is_admin()`. Nobody can grant themselves admin; the first admin is set once by running one SQL line in the Supabase dashboard, and there is no UI to create or demote admins.

### 5.4 Storage buckets (all private)

| Bucket | Path | Who can read | Who can write |
|---|---|---|---|
| `bug-attachments` | `{user_id}/{uuid}.{ext}` | that user + admin (signed URLs, 5 min) | that user; png/jpg/webp ≤ 5 MB |
| `cr-avatars` | `{batch_id}/{class_rep_id}.png` | students of that batch + admin (signed URLs, cached) | admin only; png ≤ 1 MB |
| `memes` | `{level_id}.{ext}` | any signed-in user | admin only; png/jpg/webp/gif ≤ 2 MB |

---

## 6. Authentication & OTP sign-up

**Flow**

1. Signup form: full name, college email, admission number (optional, suggested from the email when it looks like one), class, roll number, password, confirm password.
2. **Send OTP** → a Next.js server action:
   - lowercases the email and checks only the domain (`@mace.ac.in`); **any username is allowed**;
   - if an admission number is given (optional), checks it as prefix + 2-digit year + active branch code + number (e.g. `b26co152`) and that it isn't already used;
   - checks roll number isn't taken in that batch;
   - checks the throttle table (60 s resend cooldown, max 5 sends/hour/email);
   - calls Supabase `signUp(email, password, { data: { full_name, batch_id, roll_no } })`.
3. Supabase sends the **"Confirm signup"** email through Brevo. We change that email template to show `{{ .Token }}` (the 6-digit code) instead of a link. Code expiry set to **10 minutes**.
4. OTP box appears below the form. **Verify & Create Account** → server action calls `verifyOtp({ email, token, type: 'email' })`. After 5 wrong codes the email is locked for 15 minutes.
5. On success the user is signed in and lands on the dashboard (or a "waiting for approval" page if approval is on). Later logins are plain email + password.

**Server-side guarantees (not bypassable from the browser)**

- A Supabase **"Before User Created" auth hook** (a Postgres function) rejects any sign-up whose email doesn't end in the configured domain — even if someone calls the Supabase API directly with the anon key.
- The profile is created by a trigger **only when `email_confirmed_at` changes from empty to set** — i.e. only after the code is verified. The trigger copies only `full_name`, `batch_id`, `roll_no` from metadata, always sets `role = 'student'`, and ignores anything else (so a forged `role: admin` in metadata does nothing).
- Unverified users can't log in, have no profile, can't see anything; a nightly job deletes ones older than 24 h.
- Duplicate emails are rejected by Supabase Auth itself plus the unique index on `profiles.email`.

**Brevo setup (you do this in dashboards, never in code)**: verify a sender address/domain in Brevo → create an SMTP key → paste host `smtp-relay.brevo.com`, port 587, login and key into Supabase → Auth → SMTP Settings. Brevo free tier = 300 emails/day.

---

## 7. Key flows

**Publish assignment (CR)** — one RPC: validates CR rights for the batch, inserts the assignment in the batch's *current* term, inserts recipients if `selected` (de-duplicated by primary key, all checked to be in the batch), creates a notification + one recipient row per eligible student, writes an activity log. All in one transaction.

**Recipient selector (shared by assignments and notifications)** — client component: search by name/roll, add ranges (`from ≤ to` validated), multiple ranges, shows the merged de-duplicated list with a count, individual × to remove. The server RPC recomputes and re-validates the final list; the client's list is never trusted on its own.

**Tick / untick (60-second rule)** — RPC `set_completion(assignment_id, done, confirmed, expected_version)`:
- tick → `status = completed`, `completed_at = now()` (database clock).
- untick within 60 s of `completed_at` → back to pending immediately.
- untick after 60 s without `confirmed = true` → returns `needs_confirmation`; the UI shows the dialog, then calls again with `confirmed = true`.
- `expected_version` rejects stale updates from a second tab/device ("this changed on another device — refreshed").
The UI decides whether to show the dialog in advance using `completed_at` + the server's time offset, so it's correct after refresh, logout, or on another phone.

**Deadline change** — trigger on `due_at` update creates a `deadline_changed` notification for every eligible student.

**Class change request** — student creates (one pending max), can cancel. Admin approve RPC: checks roll-number conflict in the new batch (admin must set a new roll number if so), closes the old membership, opens a new one, updates `profiles.batch_id`, revokes any CR grant for the old batch, notifies the student, logs old/new class and admin. Old progress rows are kept but the old batch's content is no longer visible to the student.

**Semester promotion** — RPC `promote_batch(batch_id, expected_current_term_id)`:
locks the batch row (`SELECT … FOR UPDATE`) so two simultaneous clicks can't both run → checks caller is CR of that batch or admin → checks `expected_current_term_id` still matches (stops double promotion) → checks `semester + 1 ≤ max_semesters` → creates the next term with name from pattern → archives the old term → updates `current_term_id` → writes `promotions` + activity log → notifies the batch. One transaction: all or nothing.
**Revert (admin)**: allowed only while the new term has no assignments, notes or subjects that would be orphaned; otherwise the admin is shown what blocks it.

**Delete student (admin)** — server action with service role: revokes CR grants, deletes progress, notification rows, pending requests, avatar, then the auth user (which removes the profile). Activity logs and bug reports keep a name/email snapshot with the user link set to null. Assignments they created as a CR stay (creator shown as "Former CR"). **[D13]**

**Realtime** — the app subscribes to changes on `assignments`, `assignment_progress` (own rows) and `notification_recipients` (own rows). Supabase checks RLS before delivering each event. On any event, the client refetches the affected list through the normal protected query (never trusts the event payload). This covers Scenarios 1, 3, 4 and keeps calendar colours and meme status live.

**Meme status** — computed in the browser from the student's own already-loaded assignment list (no extra queries, nothing sent to anyone). Settings + level images are read once and cached.

**CR notification avatar** — the bell area reads the latest unread notification whose sender has a `cr_avatars` row for my batch; shows that avatar floating next to the bell with the unread count. Opening a notification marks only that one read; the avatar fades when no unread CR notifications with an avatar remain. `prefers-reduced-motion` → no float, static avatar.

**Scheduled jobs (pg_cron)** — 08:00 IST "due tomorrow" notices to students with that task pending · 03:00 cleanup of unverified sign-ups older than 24 h · (later) email delivery outbox.

---

## 8. Page structure

**Public**: `/login`, `/signup` (form + OTP), `/forgot-password` (code flow), `/pending-approval`

**Student** (everyone)
| Route | Content |
|---|---|
| `/` | Overview: welcome, 4 stat tiles (completed / pending / overdue / this week), Your Assignments (compact table with tabs), right rail: "How cooked are you?" poster + Upcoming deadlines, bottom: mini calendar + recent activity |
| `/tasks` | Full list, tabs All/Pending/Completed/Overdue, filters (subject, category, deadline), search |
| `/tasks/[id]` | Details, instructions, link, faculty, tick |
| `/calendar` | Month view, red/green/neutral dates, day panel |
| `/notes` | Subjects → modules → notes, Extra Notes at the bottom |
| `/notifications` | Inbox with read/unread |
| `/history` | Previous semesters: their assignments, progress and notes (read only) |
| `/profile` | Name, roll no, class (read only) + Request class change, theme, Report a bug + my reports, Contact admin (Instagram) |

**CR** (only shown if an active grant exists): `/cr` overview · `/cr/assignments` · `/cr/assignments/new` · `/cr/assignments/[id]` (edit + who's done) · `/cr/progress` · `/cr/notify` · `/cr/notes` · `/cr/subjects` · `/cr/semester`

**Admin**: `/admin` overview · `/admin/students` (batch picker → table) · `/admin/students/[id]` · `/admin/reps` · `/admin/classes` (batches, terms, subjects) · `/admin/assignments` · `/admin/requests` · `/admin/bugs` · `/admin/promotions` · `/admin/activity` · `/admin/settings` (general, registration & email rules, Instagram, CR avatars, meme status)

**Mobile**: bottom tab bar — Home · Tasks · Calendar · Notes · More (Profile, History, CR/Admin sections). Bell + avatar in a compact top bar. Task rows become two-line stacks with a 44 px tick target; tables become lists; no horizontal scroll.

---

## 9. Design system (summary, detailed in Stage 2)

- **Tokens** as CSS variables on `:root` / `[data-theme=dark]`, exposed to Tailwind: `bg`, `sidebar`, `surface`, `text`, `muted`, `border`, `accent`, `accent-soft` (selected nav), `success`, `warning`, `danger`, plus soft tints for stat tiles (mint / blue-grey / rose / sage) in both themes.
  - Light: bg `#FFFFFF`, sidebar `#F6FFF7`, accent `#009B72`, selected `#D9F9CE`, text `#191919` / `#737373`, border `#E8EDE9`.
  - Dark: bg `#151716`, sidebar `#1C201E`, accent `#36B88B`, selected `#263C32`, text `#F1F3F1` / `#A0A7A2`, border `#303733`, input `#202522`.
- **Type**: Inter. Page title 22/600, section 15/600, body 14/400, meta 12.5/500. Tabular numbers for counts and dates.
- **Radii**: 8 px controls, 12 px the few cards. 1 px borders. Shadows only on popovers/dialogs.
- **Components** (`/components/ui`): Button, IconButton, Input, Select, Combobox, Checkbox (animated tick), Badge (status/priority), Tabs (pill), Table/List row, Dialog, ConfirmDialog, Drawer, Toast, Skeleton, EmptyState, Calendar, ProgressBar, RecipientSelector, Avatar.
- **Logo**: the supplied logo is a raster AI render with small artefacts (e.g. a grey smudge on the light version's eye). I'll extract light/dark lockups and an icon-only crop; for crisp favicons and retina sidebars a clean SVG trace is better **[D14]**.

---

## 10. Project structure

```
NotCooked/
  app/
    (auth)/login, signup, forgot-password
    (app)/layout.tsx            sidebar + topbar, role-aware nav
    (app)/page.tsx, tasks/, calendar/, notes/, notifications/, history/, profile/
    (app)/cr/...                CR pages
    (app)/admin/...             admin pages
  components/ui/                design system
  components/<feature>/         tasks, calendar, notes, recipients, notifications, meme
  lib/supabase/                 browser, server, admin (service role, server-only) clients
  lib/validation/               zod schemas (shared client + server)
  lib/config.ts                 reads app_settings
  server/actions/               server actions
  supabase/migrations/          SQL: tables, RLS, functions, triggers, cron
  supabase/seed.sql             only structural data (your real batches/subjects)
  supabase/tests/               RLS tests run against separate test accounts
  brand/                        logo source + references
  docs/                         this file, setup & deployment guides
```

---

## 11. Decisions to approve

| ID | Decision | Recommended |
|---|---|---|
| D1 | Fresh build, or reuse an existing ClassFlow repo / Supabase project? | Fresh build, new Supabase project |
| D2 | Batch + term model (promotion moves the pointer, not the students) | Yes |
| D3 | Roll number: integer, entered at signup, unique per batch | Yes |
| D4 | Progress rows created on first tick ("no row" = pending) | Yes |
| D5 | CR promotion runs immediately (admin can revert) vs. needs admin approval | Runs immediately |
| D6 | CRs can manage subjects for their own batch's current semester | Yes |
| D7 | CR individual-progress view off by default, admin enables per CR | Yes |
| D8 | Completing after the deadline allowed, marked "late" | Yes |
| D9 | Mid-semester joiners only get class-wide tasks due after they joined | Yes |
| D10 | Meme image picked by overall pending count; auto-open by 48 h count ≥ 4 | Yes |
| D11 | Use the green visual-direction palette (`#009B72`), not the sage one | Yes |
| D12 | Registration approval off by default (toggle in settings) | Off |
| D13 | Deleting a student: hard delete account + personal rows, keep anonymised audit snapshots | Yes |
| D14 | Vectorise the logo to SVG (you in Illustrator, or me via trace) | You, in Illustrator; I'll use a raster crop until then |

**I also need from you**
1. Instagram username for Contact Admin.
2. Confirm the admission-number format: is it always `b` + 2-digit year + branch letters + 3 digits (e.g. `b26co152`)? Are there lateral-entry or other formats?
3. The real list of batches to start with (e.g. DS-B S1 2026–27) and their subjects — no fake seed data.
4. A Supabase account (free tier is fine to start) and a Vercel account; a Brevo sender address you can verify.

---

## 12. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| College mail server filtering Brevo emails | OTP codes land in spam / never arrive | Verify a sending domain in Brevo (SPF/DKIM); test with 2–3 real `@mace.ac.in` inboxes in Phase 3 before anything else. |
| Supabase free tier pauses after 7 days idle; 2 GB egress | Site down in holidays | Daily-use app rarely idles; a weekly keep-alive ping; upgrade if the class grows. |
| RLS mistakes | Privacy leak | SQL test suite that logs in as student A, student B (other class), CR, revoked CR, admin and asserts every table's visibility; run before each deploy. |
| Timezones at day boundaries | Task due 23:59 shows on the wrong calendar day | Store `timestamptz`; CR input in college timezone; calendar buckets by the viewer's local day. |
| Roll-number clashes on class moves | Approve fails | Approval UI shows the clash and asks for a new roll number. |
| Raster logo | Blurry favicon / sidebar on retina | SVG trace (D14). |
| Scope is large | Slow delivery | Build in the stated order; core student flow (tasks, tick, notifications) usable end-to-end before notes, memes, avatars. |
