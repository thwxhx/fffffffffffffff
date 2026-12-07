-- =============================================================================
-- NotCooked · Required starting data (safe to run more than once).
-- Classes and subjects are NOT seeded: add them in Admin → Classes & subjects.
-- For a throwaway local test class, see supabase/seed-sample.sql.
-- =============================================================================

insert into public.app_settings (id, email_domain, admin_instagram, timezone)
values (1, 'mace.ac.in', 'thwaaahha', 'Asia/Kolkata')
on conflict (id) do nothing;

-- Admission-number branch codes (b26CO152). Add more in Admin → Settings.
insert into public.branches (code, name) values
  ('co', 'Computer Science and Engineering (Data Science)'),
  ('cs', 'Computer Science and Engineering'),
  ('ee', 'Electrical and Electronics Engineering'),
  ('ec', 'Electronics and Communication Engineering')
on conflict (code) do nothing;

-- "How cooked are you?" levels (images are uploaded later in Admin → Settings).
insert into public.meme_levels (min_pending, max_pending, label, position)
select * from (values
  (0, 1, 'Relaxed', 0), (2, 2, 'Slightly cooked', 1), (3, 3, 'Getting cooked', 2),
  (4, 5, 'Fully cooked', 3), (6, 8, 'Extra cooked', 4), (9, null::int, 'Beyond saving', 5)
) as v(min_pending, max_pending, label, position)
where not exists (select 1 from public.meme_levels);
