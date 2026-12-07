# Backend integration guide

1. Create the Supabase project and fill `.env.local` (see `docs/stage3-checklist.md`, `.env.example`).
2. Apply the database: `npx supabase link --project-ref <ref>` then `npx supabase db push`, then run `supabase/seed.sql` in the SQL editor.
3. Make yourself admin (SQL editor): `update public.profiles set role = 'admin' where email = 'you@mace.ac.in';` (after signing up).
4. Auth settings: confirm email ON, OTP length 6, expiry 600 s; templates from `supabase/templates/`; Brevo SMTP; Auth Hook "Before User Created" → `public.hook_before_user_created`.
5. Wire the stores (the only frontend changes needed):
   - `app/(app)/layout.tsx`: replace `previewViewerForRole()` with `loadViewer()` (`lib/data/loaders.ts`); redirect `/login` if null, `/pending-approval` if status isn't active. Pass loaded data into the providers.
   - `components/student/student-data.tsx`: initial state from `loadStudentData()`; `useCompletion` commit → `rpc.setCompletion` (handle `needs_confirmation`/`conflict`); `markRead` → `rpc.markNotificationsRead`; subscribe with `subscribeStudent()` → `router.refresh()`.
   - `components/cr/cr-data.tsx`: `loadCrData()`; actions → `rpc.publishAssignment / updateAssignment / deleteAssignment / sendNotification / promoteBatch`; notes/subjects write directly to tables (RLS allows CR).
   - `components/admin/admin-data.tsx`: `loadAdminData()`; actions → matching `rpc.*`; delete/reject → `lib/admin/actions.ts`.
   - `components/platform/platform-data.tsx`: `loadPlatform()`; settings writes to `app_settings`, `branches`, `meme_levels`; uploads via `lib/supabase/storage.ts`.
   - Profile/help/class-change forms → `rpc.updateMyProfile`, `requestClassChange`, `reportBug` (+ `uploadBugScreenshot`).
6. Delete preview-only code: `lib/preview/`, `lib/auth/preview.ts` (+ its uses), `components/shell/preview-banner.tsx`.
7. Deploy on Vercel with the env vars.

Untested against a live Supabase project: `lib/data/loaders.ts`, `lib/supabase/rpc.ts`, storage/realtime helpers. The SQL itself is covered by `npm run test:db`.
