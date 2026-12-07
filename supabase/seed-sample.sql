-- =============================================================================
-- OPTIONAL sample class for LOCAL TESTING ONLY. Do not run on the live project:
-- real classes and subjects are created by the admin in the app.
-- =============================================================================
do $$
declare b uuid; t uuid;
begin
  insert into public.batches (code, label, department, admission_year, name_pattern, max_semesters)
  values ('DSB', 'DS-B', 'Data Science', 2026, 'S{sem}DSB', 8) returning id into b;
  insert into public.terms (batch_id, semester, academic_year, display_name) values (b, 1, '2026–27', 'S1DSB') returning id into t;
  update public.batches set current_term_id = t where id = b;
  insert into public.subjects (term_id, name, code) values
    (t, 'Engineering Mathematics', 'MAT101'), (t, 'Engineering Physics', 'PHY101'),
    (t, 'Programming in C', 'CST101'), (t, 'Intro to Data Science', 'DST101');
end $$;
