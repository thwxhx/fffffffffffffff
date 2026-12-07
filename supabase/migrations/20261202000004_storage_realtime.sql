-- =============================================================================
-- NotCooked · 0004 · File storage (private buckets + access rules) and Realtime
-- Files are never public: the app shows them through short-lived signed URLs.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('bug-attachments', 'bug-attachments', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']),          -- 5 MB
  ('cr-avatars',      'cr-avatars',      false, 1048576, array['image/png']),                                       -- 1 MB, transparent PNG
  ('memes',           'memes',           false, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']) -- 2 MB
on conflict (id) do nothing;

-- Bug screenshots: path {user_id}/{uuid}.{ext}. Only the reporter and admins can read.
create policy "bug files: reporter uploads to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'bug-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "bug files: reporter or admin reads" on storage.objects for select to authenticated
  using (bucket_id = 'bug-attachments' and ((storage.foldername(name))[1] = auth.uid()::text or private.is_admin()));
create policy "bug files: admin deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'bug-attachments' and private.is_admin());

-- CR avatars: path {batch_id}/{class_rep_id}.png. Students of that class read; only admins write.
create policy "avatars: class and admins read" on storage.objects for select to authenticated
  using (bucket_id = 'cr-avatars' and (private.is_admin() or (storage.foldername(name))[1] = private.my_batch()::text));
create policy "avatars: admin uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'cr-avatars' and private.is_admin());
create policy "avatars: admin replaces" on storage.objects for update to authenticated
  using (bucket_id = 'cr-avatars' and private.is_admin()) with check (bucket_id = 'cr-avatars' and private.is_admin());
create policy "avatars: admin deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'cr-avatars' and private.is_admin());

-- Meme images: any signed-in user reads; only admins write.
create policy "memes: signed-in read" on storage.objects for select to authenticated using (bucket_id = 'memes');
create policy "memes: admin uploads" on storage.objects for insert to authenticated with check (bucket_id = 'memes' and private.is_admin());
create policy "memes: admin replaces" on storage.objects for update to authenticated
  using (bucket_id = 'memes' and private.is_admin()) with check (bucket_id = 'memes' and private.is_admin());
create policy "memes: admin deletes" on storage.objects for delete to authenticated using (bucket_id = 'memes' and private.is_admin());

-- Realtime: changes to these tables are pushed to signed-in clients. Supabase
-- applies each table's RLS before delivering, so people only get rows they may see.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.assignments, public.assignment_progress, public.notification_recipients,
      public.note_modules, public.notes, public.subjects,
      public.app_settings, public.meme_levels, public.cr_avatars, public.class_reps, public.profiles;
  else
    raise notice 'supabase_realtime publication not found (fine outside Supabase).';
  end if;
end $$;
