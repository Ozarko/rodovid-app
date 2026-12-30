-- Private single-family workspace. No personal data in this migration.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.family_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','editor','viewer')),
  created_at timestamptz not null default now()
);
alter table public.family_memberships enable row level security;
revoke all on public.family_memberships from anon, authenticated;
grant select on public.family_memberships to authenticated;
create policy membership_read_self on public.family_memberships
for select to authenticated using ((select auth.uid()) = user_id);

create function private.can_read_family() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.family_memberships m where m.user_id = (select auth.uid())) $$;
create function private.can_edit_family() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.family_memberships m where m.user_id = (select auth.uid()) and m.role in ('admin','editor')) $$;
revoke all on function private.can_read_family() from public, anon;
revoke all on function private.can_edit_family() from public, anon;
grant execute on function private.can_read_family() to authenticated;
grant execute on function private.can_edit_family() to authenticated;

insert into storage.buckets (id, name, public)
values ('family-archive','family-archive',false);
create policy family_archive_read on storage.objects
for select to authenticated using (bucket_id = 'family-archive' and (select private.can_read_family()));
create policy family_archive_insert on storage.objects
for insert to authenticated with check (bucket_id = 'family-archive' and (select private.can_edit_family()));
create policy family_archive_update on storage.objects
for update to authenticated using (bucket_id = 'family-archive' and (select private.can_edit_family()))
with check (bucket_id = 'family-archive' and (select private.can_edit_family()));
create policy family_archive_delete on storage.objects
for delete to authenticated using (bucket_id = 'family-archive' and (select private.can_edit_family()));
