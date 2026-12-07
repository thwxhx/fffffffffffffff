-- =============================================================================
-- NotCooked · 0005 · Scheduled jobs (pg_cron; times are UTC)
--   02:30 UTC = 08:00 IST  → "due tomorrow" notifications
--   21:30 UTC = 03:00 IST  → remove sign-ups that never entered their code (> 24 h)
-- If pg_cron isn't available, enable it in Supabase → Database → Extensions, then
-- run the two cron.schedule lines below in the SQL editor.
-- =============================================================================
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('notcooked-due-tomorrow', '30 2 * * *', 'select private.notify_due_tomorrow()');
    perform cron.schedule('notcooked-cleanup-unverified', '30 21 * * *', 'select private.cleanup_unconfirmed_users()');
  else
    raise notice 'pg_cron not available here; schedule the jobs manually (see the header of this file).';
  end if;
end $$;
