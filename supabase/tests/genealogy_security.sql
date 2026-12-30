-- Run only in a disposable local Supabase development database after migrations.
-- Synthetic users and family data are rolled back even on success.
begin;

do $metadata$
declare
  t text;
begin
  foreach t in array array[
    'genealogy_imports', 'gedcom_records', 'people', 'families',
    'family_members', 'sources', 'events', 'citations', 'media_references'
  ]
  loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
      raise exception 'RLS disabled on %', t;
    end if;
    if has_table_privilege('anon', 'public.' || t, 'SELECT, INSERT, UPDATE, DELETE') then
      raise exception 'Anonymous privileges on %', t;
    end if;
  end loop;
end
$metadata$;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000000102'),
  ('00000000-0000-4000-8000-000000000103');
insert into public.family_memberships(user_id, role) values
  ('00000000-0000-4000-8000-000000000101', 'viewer'),
  ('00000000-0000-4000-8000-000000000102', 'editor');
insert into public.people(id, display_name) values ('synthetic_person', 'Synthetic person');
insert into public.genealogy_imports(id, source_name, sha256)
values ('00000000-0000-4000-8000-000000000111', 'synthetic.ged', repeat('f',64));

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000103', true);
do $nonmember$
begin
  if exists(select 1 from public.people where id = 'synthetic_person') then
    raise exception 'Nonmember could read';
  end if;
  begin
    insert into public.people(id, display_name) values ('synthetic_nonmember','Denied');
    raise exception 'Nonmember could insert';
  exception when insufficient_privilege then null;
  end;
end
$nonmember$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000101', true);
do $viewer$
begin
  if not exists(select 1 from public.people where id = 'synthetic_person') then
    raise exception 'Viewer cannot read';
  end if;
  begin
    insert into public.people(id, display_name) values ('synthetic_viewer','Denied');
    raise exception 'Viewer could insert';
  exception when insufficient_privilege then null;
  end;
end
$viewer$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000102', true);
do $editor$
begin
  insert into public.people(id, display_name) values ('synthetic_editor','Allowed');
  update public.people set display_name = 'Updated' where id = 'synthetic_editor';
  if not found then raise exception 'Editor could not update'; end if;
  delete from public.people where id = 'synthetic_editor';
  if not found then raise exception 'Editor could not delete'; end if;
  begin
    update public.genealogy_imports set source_name = 'Changed'
      where id = '00000000-0000-4000-8000-000000000111';
    raise exception 'Editor could edit import snapshot';
  exception when insufficient_privilege then null;
  end;
end
$editor$;

reset role;
rollback;
