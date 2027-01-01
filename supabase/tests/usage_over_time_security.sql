-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at, last_sign_in_at) values
  ('00000000-0000-4000-8000-000000000911','usage-admin@example.invalid', now(), now()),
  ('00000000-0000-4000-8000-000000000912','usage-viewer@example.invalid', now(), now() - interval '90 days'),
  ('00000000-0000-4000-8000-000000000913','usage-editor@example.invalid', now(), null),
  ('00000000-0000-4000-8000-000000000914','usage-stranger@example.invalid', now(), now());
insert into public.people(id, display_name) values ('synthetic_usage_reader','Synthetic Reader');
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000911','admin',null),
  ('00000000-0000-4000-8000-000000000912','viewer','synthetic_usage_reader'),
  ('00000000-0000-4000-8000-000000000913','editor',null);
insert into storage.buckets(id, name, public) values ('synthetic-usage','synthetic-usage',false);
insert into storage.objects(bucket_id, name, metadata, created_at) values
  ('synthetic-usage','old','{"size":1000}', now() - interval '60 days'),
  ('synthetic-usage','new','{"size":"500"}', now() - interval '3 days'),
  ('synthetic-usage','unsized','{}', now());
delete from public.usage_days;
insert into public.usage_days(day, database_bytes) values
  ((now() at time zone 'utc')::date - 31, 1000), ((now() at time zone 'utc')::date - 200, 1);
select set_config('test.month', (select count(*) from auth.users u where u.last_sign_in_at >= now() - interval '30 days')::text, true);

do $grants$
declare
  v_role text;
begin
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.usage_days'::regclass) then
    raise exception 'Row level security is off';
  end if;
  foreach v_role in array array['anon','authenticated'] loop
    if has_table_privilege(v_role, 'public.usage_days', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
      raise exception '% may touch the table', v_role;
    end if;
    if has_function_privilege(v_role, 'private.database_bytes()', 'EXECUTE') then
      raise exception '% may run the private function', v_role;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.note_usage()', 'EXECUTE')
     or has_function_privilege('anon', 'public.admin_overview()', 'EXECUTE') then
    raise exception 'Anon may run a function of the administrator';
  end if;
end
$grants$;

set local role authenticated;
do $denied$
declare
  v_user text;
begin
  -- A viewer, an editor and somebody who is not a member at all.
  foreach v_user in array array['912','913','914'] loop
    v_user := '00000000-0000-4000-8000-000000000' || v_user;
    perform set_config('request.jwt.claim.sub', v_user, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated')::text, true);
    begin
      perform public.note_usage();
      raise exception using errcode = 'XX001', message = 'Usage was noted by ' || v_user;
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.admin_overview();
      raise exception using errcode = 'XX001', message = 'The overview was read by ' || v_user;
    exception when insufficient_privilege then null;
    end;
  end loop;
end
$denied$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000911',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000911","role":"authenticated"}',true);
do $direct$
begin
  -- Even an administrator goes only through the functions.
  perform 1 from public.usage_days;
  raise exception using errcode = 'XX001', message = 'The table was read directly';
exception when insufficient_privilege then null;
end
$direct$;
-- Each call is a statement of its own, so the next one sees what it wrote.
select public.note_usage();
select public.note_usage();
do $admin$
declare
  v_told jsonb := public.admin_overview();
  v_bucket jsonb;
begin
  if jsonb_array_length(v_told -> 'database_days') <> 2 then
    raise exception 'The days are wrong: %', v_told -> 'database_days';
  end if;
  if v_told #>> '{database_days,0,bytes}' is distinct from '1000'
     or (v_told #>> '{database_days,1,bytes}')::bigint <= 0
     or v_told #>> '{database_days,1,day}' is distinct from ((now() at time zone 'utc')::date)::text then
    raise exception 'The measures are wrong: %', v_told -> 'database_days';
  end if;
  if (v_told ->> 'database_bytes')::bigint < pg_database_size(current_database()) then
    raise exception 'The size is less than this one database';
  end if;
  if v_told ->> 'read_only' is distinct from 'false' then raise exception 'The database is said to be read-only'; end if;
  if v_told ->> 'signed_in_30_days' is distinct from current_setting('test.month') then
    raise exception 'Sign-ins are counted wrong';
  end if;
  select b into v_bucket from jsonb_array_elements(v_told -> 'buckets') b where b ->> 'id' = 'synthetic-usage';
  if v_bucket ->> 'bytes' is distinct from '1500' or v_bucket ->> 'month_bytes' is distinct from '500'
     or v_bucket ->> 'unsized' is distinct from '1'
     or (v_bucket ->> 'since')::timestamptz is distinct from now() - interval '60 days' then
    raise exception 'The growth of the files is wrong: %', v_bucket;
  end if;
end
$admin$;
reset role;
do $once$
begin
  if (select count(*) from public.usage_days where day = (now() at time zone 'utc')::date) <> 1 then
    raise exception 'A day is written more than once';
  end if;
end
$once$;

rollback;
