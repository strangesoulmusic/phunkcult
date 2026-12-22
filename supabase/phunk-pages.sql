begin;
create table if not exists public.phunk_page_versions (
 revision bigint generated always as identity primary key,
 published_at timestamptz not null default now(),
 published_by uuid not null default auth.uid(),
 content jsonb not null check(jsonb_typeof(content)='object' and octet_length(content::text)<160000),
 gate_hash text
);
alter table public.phunk_page_versions enable row level security;
revoke all on public.phunk_page_versions from public,anon,authenticated;
create or replace function public.phunk_live_pages() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('revision',revision,'content',content,'customGate',gate_hash is not null)
 from public.phunk_page_versions order by revision desc limit 1), '{"revision":0,"content":{},"customGate":false}'::jsonb);
$$;
create or replace function public.phunk_page_history() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or public.is_phunk_admin() is not true then raise exception 'Admin required'; end if;
 return coalesce((select jsonb_agg(to_jsonb(v) order by revision desc) from
 (select revision,published_at,content from public.phunk_page_versions order by revision desc limit 30) v),'[]'::jsonb);
end;
$$;
create or replace function public.phunk_publish_pages(expected_revision bigint, page_content jsonb, new_pass text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous public.phunk_page_versions%rowtype; secret text; new_id bigint;
begin
 if auth.uid() is null or public.is_phunk_admin() is not true then raise exception 'Admin required'; end if;
 lock table public.phunk_page_versions in share row exclusive mode;
 select * into previous from public.phunk_page_versions order by revision desc limit 1;
 if expected_revision is distinct from coalesce(previous.revision,0) then raise exception 'A newer version is live. Reload and review your draft.'; end if;
 secret:=previous.gate_hash;
 if new_pass is not null then
  if length(trim(new_pass))<8 or octet_length(new_pass)>72 then raise exception 'Choose at least 8 characters and at most 72 bytes.'; end if;
  secret:=extensions.crypt(new_pass,extensions.gen_salt('bf',10));
 end if;
 insert into public.phunk_page_versions(content,gate_hash) values(page_content,secret) returning revision into new_id;
 return jsonb_build_object('revision',new_id,'content',page_content,'customGate',secret is not null);
end;
$$;
create or replace function public.phunk_gate_check(phrase text) returns boolean
language plpgsql security definer set search_path='' as $$
declare secret text;
begin
 select gate_hash into secret from public.phunk_page_versions order by revision desc limit 1;
 if secret is null or phrase is null or octet_length(phrase)>72 then return false; end if;
 return extensions.crypt(phrase,secret)=secret;
end;
$$;
revoke all on function public.phunk_live_pages(), public.phunk_page_history(),public.phunk_publish_pages(bigint,jsonb,text),public.phunk_gate_check(text) from public,anon,authenticated;
grant execute on function public.phunk_live_pages(),public.phunk_gate_check(text) to anon,authenticated;
grant execute on function public.phunk_page_history(),public.phunk_publish_pages(bigint,jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
