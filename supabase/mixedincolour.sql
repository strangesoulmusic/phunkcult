-- Independent configuration for the mixedincolour website.
-- Existing PHUNK CULT account membership is the only write authorization.
begin;
create table public.mixedincolour_content (
  id integer primary key check (id = 1),
  revision bigint not null default 1 check (revision > 0),
  content jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object' and octet_length(content::text) < 262144),
  updated_at timestamptz not null default now()
);
alter table public.mixedincolour_content enable row level security;
revoke all on public.mixedincolour_content from public, anon, authenticated;
grant select on public.mixedincolour_content to anon, authenticated;
grant update (revision, content, updated_at) on public.mixedincolour_content to authenticated;
create policy "mixedincolour public read" on public.mixedincolour_content for select to anon, authenticated using (true);
create policy "mixedincolour admin update" on public.mixedincolour_content for update to authenticated
  using ((select public.is_phunk_admin())) with check ((select public.is_phunk_admin()));
insert into public.mixedincolour_content(id) values(1);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('mixedincolour-audio','mixedincolour-audio',true,52428800,
  array['audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/wave','audio/vnd.wave','audio/flac','audio/x-flac','audio/mp4','audio/x-m4a','audio/aac','audio/ogg']);
create policy "mixedincolour admin upload" on storage.objects for insert to authenticated
  with check (bucket_id='mixedincolour-audio' and (select public.is_phunk_admin()));
create policy "mixedincolour admin read files" on storage.objects for select to authenticated
  using (bucket_id='mixedincolour-audio' and (select public.is_phunk_admin()));
create policy "mixedincolour admin remove files" on storage.objects for delete to authenticated
  using (bucket_id='mixedincolour-audio' and (select public.is_phunk_admin()));
commit;
