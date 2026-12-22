-- Burger Quiz : tables préfixées bq_, isolées du reste du projet.
create schema if not exists bq_private;
revoke all on schema bq_private from public;
grant usage on schema bq_private to anon, authenticated;

create table bq_private.invitations (
  code_hash text primary key,
  created_at timestamptz not null default now()
);

create table public.bq_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.bq_questions (
  id text primary key check (char_length(id) between 1 and 80),
  type text not null check (type in ('N','S','I','M','L','A','B','C','G','T')),
  theme text not null default 'Mes questions' check (char_length(theme) <= 80),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000),
  hidden boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.bq_parties (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 120),
  is_template boolean not null default false,
  published boolean not null default false,
  slides jsonb not null default '[]'::jsonb check (jsonb_typeof(slides) = 'array'),
  bdm_lists jsonb not null default '[]'::jsonb check (jsonb_typeof(bdm_lists) = 'array'),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  updated_at timestamptz not null default now()
);
create index bq_parties_updated_idx on public.bq_parties (updated_at desc);

create function bq_private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.bq_admins a where a.user_id = (select auth.uid())) $$;
revoke all on function bq_private.is_admin() from public;
grant execute on function bq_private.is_admin() to anon, authenticated;

create function bq_private.touch() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;
create trigger bq_questions_touch before update on public.bq_questions for each row execute function bq_private.touch();
create trigger bq_parties_touch before update on public.bq_parties for each row execute function bq_private.touch();

-- Un compte devient administrateur avec un code d'invitation à usage unique.
create function public.bq_claim_admin(code text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare ok integer;
begin
  if (select auth.uid()) is null then return false; end if;
  if exists (select 1 from public.bq_admins where user_id = (select auth.uid())) then return true; end if;
  delete from bq_private.invitations
   where code_hash = encode(extensions.digest(upper(trim(code)), 'sha256'), 'hex');
  get diagnostics ok = row_count;
  if ok = 0 then return false; end if;
  insert into public.bq_admins (user_id) values ((select auth.uid()));
  return true;
end $$;
revoke all on function public.bq_claim_admin(text) from public, anon;
grant execute on function public.bq_claim_admin(text) to authenticated;

alter table bq_private.invitations enable row level security;
alter table public.bq_admins enable row level security;
alter table public.bq_questions enable row level security;
alter table public.bq_parties enable row level security;

revoke all on public.bq_admins, public.bq_questions, public.bq_parties from anon, authenticated;
grant select on public.bq_admins to authenticated;
grant select on public.bq_questions, public.bq_parties to anon, authenticated;
grant insert, update, delete on public.bq_questions, public.bq_parties to authenticated;

create policy bq_admins_self on public.bq_admins for select to authenticated using (user_id = (select auth.uid()));

create policy bq_questions_read on public.bq_questions for select to anon, authenticated using ((select bq_private.is_admin()));
create policy bq_questions_insert on public.bq_questions for insert to authenticated with check ((select bq_private.is_admin()));
create policy bq_questions_update on public.bq_questions for update to authenticated using ((select bq_private.is_admin())) with check ((select bq_private.is_admin()));
create policy bq_questions_delete on public.bq_questions for delete to authenticated using ((select bq_private.is_admin()));

create policy bq_parties_read on public.bq_parties for select to anon, authenticated using (published or (select bq_private.is_admin()));
create policy bq_parties_insert on public.bq_parties for insert to authenticated with check ((select bq_private.is_admin()));
create policy bq_parties_update on public.bq_parties for update to authenticated using ((select bq_private.is_admin())) with check ((select bq_private.is_admin()));
create policy bq_parties_delete on public.bq_parties for delete to authenticated using ((select bq_private.is_admin()));

-- Médias : espace privé, lisible pour une partie publiée (dossier = identifiant de la partie).
insert into storage.buckets (id, name, public, file_size_limit) values ('bq-medias', 'bq-medias', false, 52428800);

create policy bq_medias_read on storage.objects for select to anon, authenticated using (
  bucket_id = 'bq-medias' and (
    (select bq_private.is_admin())
    or (storage.foldername(objects.name))[1] in (select p.id::text from public.bq_parties p where p.published)
  ));
create policy bq_medias_insert on storage.objects for insert to authenticated with check (bucket_id = 'bq-medias' and (select bq_private.is_admin()));
create policy bq_medias_update on storage.objects for update to authenticated using (bucket_id = 'bq-medias' and (select bq_private.is_admin())) with check (bucket_id = 'bq-medias' and (select bq_private.is_admin()));
create policy bq_medias_delete on storage.objects for delete to authenticated using (bucket_id = 'bq-medias' and (select bq_private.is_admin()));
