-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at, last_sign_in_at) values
  ('00000000-0000-4000-8000-000000000901','overview-admin@example.invalid', now(), now()),
  ('00000000-0000-4000-8000-000000000902','overview-viewer@example.invalid', now(), now() - interval '90 days'),
  ('00000000-0000-4000-8000-000000000903','overview-editor@example.invalid', now(), null),
  ('00000000-0000-4000-8000-000000000904','overview-stranger@example.invalid', now(), now());
insert into public.people(id, display_name) values ('synthetic_reader','Synthetic Reader');
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000901','admin',null),
  ('00000000-0000-4000-8000-000000000902','viewer','synthetic_reader'),
  ('00000000-0000-4000-8000-000000000903','editor',null);
insert into storage.buckets(id, name, public) values ('synthetic-overview','synthetic-overview',false);
insert into storage.objects(bucket_id, name, metadata) values
  ('synthetic-overview','a','{"size":1000}'), ('synthetic-overview','b','{"size":"500"}'),
  ('synthetic-overview','c','{}'), ('synthetic-overview','d',null), ('synthetic-overview','e','{"size":"much"}');
-- What the answer has to be, counted by the one who sees everything.
select set_config('test.accounts', (select count(*) from auth.users)::text, true),
  set_config('test.members', (select count(*) from public.family_memberships)::text, true),
  set_config('test.month', (select count(*) from auth.users u where u.last_sign_in_at >= date_trunc('month', now()))::text, true);

set local role anon;
do $anon$
begin
  begin
    perform public.admin_overview();
    raise exception using errcode = 'XX001', message = 'Anon read the overview';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_members();
    raise exception using errcode = 'XX001', message = 'Anon read the members';
  exception when insufficient_privilege then null;
  end;
end
$anon$;
reset role;

set local role authenticated;
do $denied$
declare
  v_user text;
begin
  -- A viewer, an editor and somebody who is not a member at all.
  foreach v_user in array array['902','903','904'] loop
    v_user := '00000000-0000-4000-8000-000000000' || v_user;
    perform set_config('request.jwt.claim.sub', v_user, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated')::text, true);
    begin
      perform public.admin_overview();
      raise exception using errcode = 'XX001', message = 'The overview was read by ' || v_user;
    exception when insufficient_privilege then null;
    end;
    begin
      perform 1 from public.admin_members();
      raise exception using errcode = 'XX001', message = 'The members were read by ' || v_user;
    exception when insufficient_privilege then null;
    end;
  end loop;
end
$denied$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000901',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000901","role":"authenticated"}',true);
do $admin$
declare
  v_told jsonb := public.admin_overview();
  v_bucket jsonb;
begin
  if coalesce((v_told ->> 'database_bytes')::bigint, 0) <= 0 then raise exception 'The size of the database is missing'; end if;
  if v_told ->> 'accounts' is distinct from current_setting('test.accounts')
     or v_told ->> 'members' is distinct from current_setting('test.members')
     or v_told ->> 'signed_in_this_month' is distinct from current_setting('test.month')
     or (v_told ->> 'without_access')::int
       is distinct from current_setting('test.accounts')::int - current_setting('test.members')::int then
    raise exception 'People are counted wrong: %', v_told;
  end if;
  select b into v_bucket from jsonb_array_elements(v_told -> 'buckets') b where b ->> 'id' = 'synthetic-overview';
  -- How fast the files grow is checked in usage_over_time_security.sql.
  if v_bucket - 'month_bytes' - 'since' is distinct from '{"id":"synthetic-overview","files":5,"bytes":1500,"unsized":3}'::jsonb then
    raise exception 'Files are counted wrong: %', v_bucket;
  end if;
  if not exists (
    select 1 from public.admin_members() m
    where m.user_id = '00000000-0000-4000-8000-000000000902' and m.role = 'viewer' and m.person_id = 'synthetic_reader'
      and m.email = 'overview-viewer@example.invalid' and m.joined_at is not null and m.last_sign_in_at is not null
  ) then
    raise exception 'A member is missing';
  end if;
  if exists (select 1 from public.admin_members() m where m.user_id = '00000000-0000-4000-8000-000000000904') then
    raise exception 'A stranger is listed among the members';
  end if;
  -- The functions open nothing but themselves.
  begin
    perform 1 from auth.users;
    raise exception using errcode = 'XX001', message = 'An administrator read the accounts directly';
  exception when insufficient_privilege then null;
  end;
end
$admin$;
reset role;

do $grants$
begin
  if has_function_privilege('anon','public.admin_overview()','EXECUTE')
     or has_function_privilege('anon','public.admin_members()','EXECUTE') then
    raise exception 'Unsafe grant';
  end if;
end
$grants$;
rollback;
