# NotCooked — Project status report

**Date:** 2 December 2026 · **Stage:** ✅ **Design stage marked complete by the project owner on 2 December 2026** (Stages 1–2: architecture, design and full frontend). Backend (Stage 3 onward) not started; it will be integrated later, outside this project, using this report and `docs/stage3-checklist.md`.

**In one line:** every screen in the spec is built, works end to end on sample data, has been tested on desktop and phone in light and dark mode, and is structured so Supabase, Brevo and Vercel plug in at a small number of known places.

---

## 1. How to run and check it

| What | How |
|---|---|
| Open the app | Preview **notcooked** (port 3100), or `tools/dev.sh` in Terminal |
| See other roles | Yellow banner → **View as: Student / CR / Admin** (preview only) |
| Sign-in screens | `/login`, `/signup`, `/forgot-password`, `/pending-approval` (preview code: **123456**) |
| Automated tests | `npm test` (40 tests) |
| Type-check / lint | `npm run typecheck`, `npm run lint` |
| Production build | `npx next build` (passes) |

Sample data resets when you reload or switch role; that's expected until the database exists.

---

## 2. Completed

### Student (34 pages overall across all roles)
- **Dashboard:** greeting with a contextual line, 4 stat tiles, assignments table with tabs, upcoming deadlines, mini calendar, recent activity, semester progress, the "How cooked are you?" card (manual reveal; auto-reveal driven by the admin's rules and images).
- **Assignments:** search, subject / category / deadline filters, All / Pending / Completed / Overdue, detail page (instructions, safe attachment link, faculty, sticky "Mark as done" on phones).
- **Ticking work off:** instant tick; untick within 60 seconds is immediate; after 60 seconds your exact confirmation dialog. The rule is a tested function using the completion timestamp, ready to use the database's `completed_at`.
- **Calendar:** month view, red (anything pending) / green (all done) / plain, today ring, day panel with ticking. Colours update instantly after ticks, new work, deadline changes and deletes.
- **Notes:** subject → module → Drive links, Extra notes, search; only Google Drive/Docs links open.
- **Notifications:** read/unread, opening one marks only that one, "Mark all as read", priorities, sender.
- **CR notification avatar:** the admin-uploaded transparent PNG floats beside the bell for unread CR notifications. It shows the latest sender plus "+N", fades out when they're read, never covers or blocks the bell, makes room on phones, and doesn't move for reduced-motion users.
- **Previous semesters:** after a promotion, the old semester's assignments (with your own completion) and notes, read-only.
- **Profile:** edit name and roll number (validated); email, admission number and role locked; class change request (one pending, cancellable); theme; sign out.
- **Help & support:** Contact Admin (Instagram `thwaaahha`, editable by the admin), bug report with screenshot checks (PNG/JPG/WebP ≤ 5 MB), your own reports with status and admin reply.
- **Search** (top bar): your assignments and your class's notes.

### Class rep
- CR overview, Manage assignments (upcoming / past, search, edit, delete with impact count), Create / Edit assignment (all spec fields; deadline-change warning).
- **Recipient picker** (assignments and notifications): entire class or selected; multiple roll ranges, merged with no duplicates; individuals by name/roll; remove from range; review list; live count.
- Assignment progress (completed / missed / late, per-student list only if the admin allows it; "Remind N pending" pre-fills a reminder to exactly those students).
- Class progress by assignment and by student.
- Send notification with priority; history of what was sent; never changes completion.
- Manage notes (modules, notes, Drive-only links), Subjects (in-use subjects can't be deleted), Semester promotion (your exact confirmation text, history).
- The CR's own student view updates like Realtime will: new work, "Deadline changed" notices, promotion → Previous semesters.

### Admin
- Overview (counts, "needs attention", classes, recent activity).
- Students by class: search across classes (name, email, roll, admission number), role/status filters, approve/reject registrations.
- Student page: edit name / roll / admission number (uniqueness checks), move class (ends CR access for the old class), grant/revoke CR, individual-progress permission, personal notification, suspend/reactivate, delete (type the email to confirm; can't delete yourself).
- Class reps, Classes & subjects (pattern-based names, subjects per semester, promote, reverse only while safe), All assignments (delete/restore), Class change requests (approve moves the student; asks for a new roll number on clashes), Bug reports, Activity log (every admin action recorded).
- Settings: registration approval, email domain + checker, **admission numbers** (prefixes, digit count, branch codes you add/rename/switch off; codes in use can't be deleted) + checker, Instagram, **CR avatars** (PNG ≤ 1 MB, must be transparent, previewed on light and dark), **meme status** (on/off, auto-reveal threshold and window, levels with images, default level, overlap check, preview tester).

### Sign-in
- Login (with inline "verify your email" for unverified accounts), Sign-up with 6-digit code (paste / phone auto-fill, resend countdown, admission-number suggestion), Forgot password (code + new password), Waiting for approval / Suspended.
- **Email rule:** only `@mace.ac.in` is required; any username. Admission number is separate, optional, validated against configurable branch codes.
- These call the **real** Supabase sign-in functions through server actions, with server-side validation and rate limiting. Until Supabase exists they use a clearly marked local preview.

### Design system and quality
- Tokens for light and dark (your palettes), Inter, official logo cut-outs (light/dark, icon, favicon, app icon), no flash of the wrong theme, consistent components (buttons, inputs, selects, badges, tabs, dialogs, switches, progress, skeletons, empty states).
- Responsive: sidebar (collapsible) on desktop; top bar + bottom tabs + drawer on phones. Every page checked at 375 px with no sideways scrolling.
- Accessibility: keyboard focus styles, skip-to-content link, labelled controls, screen-reader text on icons, reduced-motion support, AA-contrast accent text.
- 404 page, error page with "Try again", loading skeletons, "Add to Home Screen" manifest.
- Security-minded frontend: links limited to http(s); notes limited to Google Drive/Docs; instructions shown as plain text, never HTML; uploads type/size checked; redirects limited to this site.
- **40 automated tests** for the core rules: email, admission numbers, sign-up form, 60-second undo, deadlines and calendar days, calendar colours, meme levels and the 48-hour trigger, recipient ranges, class progress, link safety, form rules.

---

## 3. Your spec's 8 scenarios

| # | Scenario | Frontend | Needs backend to be real |
|---|---|---|---|
| 1 | CR publishes → everyone sees it without refreshing | Done for the CR's own view (same session) | Realtime across all students' devices |
| 2 | My completion doesn't affect a classmate | Done (completion is per student by design) | Per-student rows + RLS |
| 3 | Deadline changes → everyone sees it + notification | Done in the CR's own view | Database trigger → notifications for all recipients |
| 4 | CR reminder reaches me | Done (CR to themself; "Remind N pending" pre-fill) | Notification rows per recipient |
| 5 | Undo an accidental tick | Done (60-second rule, tested) | `set_completion` with the database clock |
| 6 | Student opens /admin directly | Friendly "Admin access only" page | RLS + server checks (the real protection) |
| 7 | Admin removes CR → loses access immediately | Done in the admin UI | Live role check in RLS |
| 8 | New student gets the class's active work | Sign-up flow built | Visibility rules in the database |

---

## 4. Not done in the frontend (and why)

| Item | Status |
|---|---|
| Changes made in one role reaching another role (e.g. a student's class-change request appearing in the admin's list) | Not possible in the preview: each "View as" role has its own sample data and resets on switch. In Stage 3 they share one database. Within one role it all works. |
| Theme saved to your account (follows you to other devices) | Saved per browser only; moves to `profiles.theme` in Stage 3. |
| Bug-report screenshots visible to the admin | The admin sees the file name; viewing needs private storage (Stage 3). |
| End-to-end browser tests with several real accounts | Not set up. Logic has unit tests, and every screen was checked by hand in the browser. Multi-account privacy tests (student A vs B, CR vs revoked CR) need the database; recommended in Stage 5. |
| Email notifications for reminders | Out of scope for v1 by your spec ("in-app first"). The notification design leaves room for it. |
| Logo as vector (SVG) | Uses clean PNG cut-outs from your image. A traced SVG would be sharper on very large screens (decision D14). |
| Charts | None by design; progress bars are used instead (your "only where it genuinely helps" rule). |
| Students editing their own admission number after sign-up | Deliberately admin-only, like class and email. Easy to open up if you want. |

---

## 5. What needs backend integration (where it plugs in)

Everything below already has its screen and its "seam", the one place to connect it.

| Feature | Needs | Plug-in point |
|---|---|---|
| Who is signed in, their role, CR grants | Supabase Auth + `profiles`, `class_reps` | `app/(app)/layout.tsx` (replace `previewViewerForRole`), `proxy.ts` (ready) |
| Student data: assignments + own progress, notifications, notes, subjects, past semesters, bug reports | Tables + RLS + Realtime | `components/student/student-data.tsx` (functions marked "Realtime stand-in") |
| Ticking / unticking | `set_completion(assignment, done, confirmed, version)` | `lib/use-completion.ts` → `commit` |
| CR actions: publish/edit/delete, notify, notes, subjects, promote | Database functions that re-check CR rights | `components/cr/cr-data.tsx` |
| Admin actions (move, grant/revoke, approve, delete account, settings…) | Admin-only functions; account deletion via a server action with the secret key | `components/admin/admin-data.tsx` |
| Platform settings (meme levels/images, CR avatars, Instagram, branches, email domain) | `app_settings`, `meme_levels`, `cr_avatars`, `branches` + Storage buckets | `components/platform/platform-data.tsx` |
| Sign-up / code / login / reset | Supabase Auth settings, Brevo SMTP, email templates, `signup_precheck`, `auth_throttle`, `public_signup_config`, before-user-created hook, profile trigger | `lib/auth/actions.ts`, `lib/auth/config.ts` (already written against these) |
| Waiting for approval | `profiles.status` | `app/(auth)/pending-approval/page.tsx` (already queries it) |
| Uploads (bug screenshots, CR avatars, meme images) | Private Storage buckets + signed URLs | The upload handlers in help and settings (validation already done) |
| Deploy | Vercel + env vars | `.env.example`, `docs/stage3-checklist.md` |

### Preview-only code to remove in Stage 3
- `lib/preview/` (all sample data)
- `lib/auth/preview.ts` (the "123456" code) and its uses in `lib/auth/actions.ts` / `lib/auth/config.ts`
- `components/shell/preview-banner.tsx` and the "View as" cookie (`lib/preview/role.ts`)
- The sample-data starting values inside the four stores listed above

Nothing outside these needs rewriting: screens, components, validation, tests and the sign-in code stay as they are.

---

## 6. Known limitations and risks

- **College email filtering:** the biggest risk for 6-digit codes. Test with real `@mace.ac.in` inboxes first (see `docs/stage3-checklist.md`).
- **Supabase free plan pauses** after 7 days without visits; daily use avoids it.
- **Timezone:** deadlines show in each student's own timezone; CRs enter deadlines in theirs. Fine for one college; noted for travel.
- **The preview is not secure, and doesn't try to be:** anyone can switch role with the banner. Real security comes from RLS in Stage 3.

---

## 7. Decisions on record

- Architecture approved with defaults D1–D14 (`docs/architecture.md`).
- Email rule: domain only; admission number separate and optional, validated by admin-configurable branch codes (CO, CS, EE, EC to start).
- Instagram: `thwaaahha`. Classes and subjects: you'll add them in the admin panel.
- Backend setup (Supabase, Brevo, Vercel): you'll do it later with outside help, using `docs/stage3-checklist.md` and this report.

---

## 8. Update — 6 December 2026: backend foundation added and handover ZIP verified

**Added since section 1–7 were written:**
- `supabase/migrations/` (5 files): full schema, RLS on every table, ~30 database functions, private storage buckets + policies, Realtime registration, pg_cron jobs. `supabase/seed.sql`, `seed-sample.sql`, `config.toml`, email templates in `supabase/templates/`.
- 29 database tests (`npm run test:db`) that run the real migrations in PGlite and check privacy/permissions as different users. All pass.
- Data layer (written, type-checked, **not yet connected to the screens or run against live Supabase**): `lib/supabase/rpc.ts`, `lib/data/loaders.ts`, `lib/data/mappers.ts`, `lib/supabase/storage.ts`, `lib/supabase/realtime.ts`, `lib/supabase/client.ts`, `lib/supabase/errors.ts`, `lib/admin/actions.ts`.
- `docs/backend-integration.md`: step-by-step wiring guide.

**Verification:** the ZIP was extracted into an empty folder and passed `npm ci`, `npm test` (69 tests) and `npm run build` without the original folder.

**Still true:** the screens run on sample data until the four stores are wired to the loaders (see `docs/backend-integration.md`).
