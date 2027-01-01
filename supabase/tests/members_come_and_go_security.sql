-- Synthetic rows only. Everything is rolled back. The database must hold no other administrators.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000a01','turn-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000a02','turn-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000a03','turn-editor@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000a04','turn-stranger@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000a05','turn-newcomer@example.invalid', now());
insert into public.people(id, display_name) values
  ('synthetic_one','Synthetic One'), ('synthetic_two','Synthetic Two'), ('synthetic_three','Synthetic Three');
insert into public.family_memberships(user_id, role, person_id, created_at) values
  ('00000000-0000-4000-8000-000000000a01','admin','synthetic_one', now()),
  ('00000000-0000-4000-8000-000000000a02','viewer','synthetic_two', now() - interval '30 days'),
  ('00000000-0000-4000-8000-000000000a03','editor','synthetic_three', now());
insert into storage.objects(bucket_id, name) values ('family-archive','photos/synthetic-turn/full.webp');
-- A forgotten invitation must not become a way back.
insert into public.family_invitations(auth_user_id, invited_email, person_id, role, created_by) values
  ('00000000-0000-4000-8000-000000000a02','turn-viewer@example.invalid','synthetic_two','viewer',
   '00000000-0000-4000-8000-000000000a01');

create function public.synthetic_sign_in(p_tail text) returns void language plpgsql as $fn$
declare
  v_user text := '00000000-0000-4000-8000-000000000' || p_tail;
begin
  perform set_config('request.jwt.claim.sub', v_user, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_user, 'role', 'authenticated')::text, true);
end
$fn$;
grant execute on function public.synthetic_sign_in(text) to authenticated;

set local role anon;
do $anon$
declare
  v_call text;
begin
  foreach v_call in array array[
    $$select public.set_member_role('00000000-0000-4000-8000-000000000a02','admin')$$,
    $$select public.revoke_member('00000000-0000-4000-8000-000000000a02')$$,
    $$select public.restore_member('00000000-0000-4000-8000-000000000a02')$$,
    $$select * from public.admin_former_members()$$,
    $$select * from public.family_former_members$$
  ] loop
    begin
      execute v_call;
      raise exception using errcode = 'XX001', message = 'Anon was let in: ' || v_call;
    exception when insufficient_privilege then null;
    end;
  end loop;
end
$anon$;
reset role;

set local role authenticated;
do $denied$
declare
  v_user text;
  v_call text;
begin
  -- A viewer, an editor and somebody who is not a member. A viewer cannot even raise themselves.
  foreach v_user in array array['a02','a03','a04'] loop
    perform public.synthetic_sign_in(v_user);
    foreach v_call in array array[
      $$select public.set_member_role('00000000-0000-4000-8000-000000000a02','admin')$$,
      $$select public.revoke_member('00000000-0000-4000-8000-000000000a01')$$,
      $$select public.revoke_member('00000000-0000-4000-8000-000000000a02')$$,
      $$select public.restore_member('00000000-0000-4000-8000-000000000a02')$$,
      $$select * from public.admin_former_members()$$,
      $$update public.family_memberships set role = 'admin'$$,
      $$delete from public.family_memberships$$,
      $$insert into public.family_former_members(user_id, joined_at) values ('00000000-0000-4000-8000-000000000a04', now())$$
    ] loop
      begin
        execute v_call;
        raise exception using errcode = 'XX001', message = v_user || ' was let in: ' || v_call;
      exception when insufficient_privilege then null;
      end;
    end loop;
  end loop;
end
$denied$;

select public.synthetic_sign_in('a01');
do $admin$
declare
  v_call text;
begin
  foreach v_call in array array[
    -- Nobody changes themselves.
    $$select public.set_member_role('00000000-0000-4000-8000-000000000a01','viewer')$$,
    $$select public.revoke_member('00000000-0000-4000-8000-000000000a01')$$,
    $$select public.restore_member('00000000-0000-4000-8000-000000000a01')$$,
    -- Roles that are not given, and people who are not there.
    $$select public.set_member_role('00000000-0000-4000-8000-000000000a02','editor')$$,
    $$select public.set_member_role('00000000-0000-4000-8000-000000000a02','owner')$$,
    $$select public.set_member_role('00000000-0000-4000-8000-000000000a02',null)$$,
    $$select public.set_member_role('00000000-0000-4000-8000-000000000a04','viewer')$$,
    $$select public.set_member_role(null,'viewer')$$,
    $$select public.revoke_member('00000000-0000-4000-8000-000000000a04')$$,
    $$select public.revoke_member(null)$$,
    $$select public.restore_member('00000000-0000-4000-8000-000000000a02')$$
  ] loop
    begin
      execute v_call;
      raise exception using errcode = 'XX001', message = 'Accepted: ' || v_call;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  -- The tables stay closed for direct writing even to an administrator.
  foreach v_call in array array[
    $$update public.family_memberships set role = 'admin'$$,
    $$delete from public.family_memberships$$,
    $$delete from public.family_former_members$$
  ] loop
    begin
      execute v_call;
      raise exception using errcode = 'XX001', message = 'Written directly: ' || v_call;
    exception when insufficient_privilege then null;
    end;
  end loop;
end
$admin$;

-- While they are a member they read the archive.
select public.synthetic_sign_in('a02');
do $before$
begin
  if not exists(select 1 from public.people where id = 'synthetic_two')
     or not exists(select 1 from storage.objects where name = 'photos/synthetic-turn/full.webp') then
    raise exception 'A viewer does not read the archive';
  end if;
end
$before$;

select public.synthetic_sign_in('a01');
select public.revoke_member('00000000-0000-4000-8000-000000000a02');
do $left$
begin
  if exists(select 1 from public.family_memberships where user_id = '00000000-0000-4000-8000-000000000a02') then
    raise exception 'The access is still there';
  end if;
  if not exists(select 1 from public.admin_former_members() f
      where f.user_id = '00000000-0000-4000-8000-000000000a02' and f.person_id = 'synthetic_two'
        and f.email = 'turn-viewer@example.invalid') then
    raise exception 'The one who left is not remembered';
  end if;
end
$left$;

select public.synthetic_sign_in('a02');
do $revoked$
begin
  if exists(select 1 from public.people) then raise exception 'The revoked read people'; end if;
  if exists(select 1 from storage.objects where bucket_id = 'family-archive') then raise exception 'The revoked read files'; end if;
  if exists(select 1 from public.family_former_members) then raise exception 'The revoked read the former members'; end if;
  begin
    insert into storage.objects(bucket_id, name) values ('family-archive',
      'proposals/00000000-0000-4000-8000-000000000a02/00000000-0000-4000-8000-000000000aaa/full.webp');
    raise exception using errcode = 'XX001', message = 'The revoked wrote a file';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.claim_family_invitation();
    raise exception using errcode = 'XX001', message = 'The revoked came back by an old invitation';
  exception when insufficient_privilege then null;
  end;
end
$revoked$;
reset role;
do $account$
begin
  if not exists(select 1 from auth.users where id = '00000000-0000-4000-8000-000000000a02') then
    raise exception 'The account was deleted';
  end if;
end
$account$;

set local role authenticated;
select public.synthetic_sign_in('a01');
do $back$
begin
  if public.restore_member('00000000-0000-4000-8000-000000000a02') is distinct from 'synthetic_two' then
    raise exception 'The place in the tree was lost';
  end if;
  if not exists(select 1 from public.family_memberships where user_id = '00000000-0000-4000-8000-000000000a02'
      and role = 'viewer' and person_id = 'synthetic_two' and created_at < now() - interval '29 days') then
    raise exception 'The member did not come back as they were';
  end if;
  if exists(select 1 from public.family_former_members) then raise exception 'Still among the former members'; end if;
end
$back$;
select public.synthetic_sign_in('a02');
do $again$
begin
  if not exists(select 1 from public.people where id = 'synthetic_two')
     or not exists(select 1 from storage.objects where name = 'photos/synthetic-turn/full.webp') then
    raise exception 'The one who came back does not read the archive';
  end if;
end
$again$;

-- Somebody else took the place, so the first one comes back without it.
select public.synthetic_sign_in('a01');
select public.revoke_member('00000000-0000-4000-8000-000000000a02');
reset role;
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000a05','viewer','synthetic_two');
set local role authenticated;
select public.synthetic_sign_in('a01');
do $taken$
declare
  v_place text;
begin
  -- On its own, because one expression does not see the rows that it has just written.
  v_place := public.restore_member('00000000-0000-4000-8000-000000000a02');
  if v_place is not null
     or not exists(select 1 from public.family_memberships
       where user_id = '00000000-0000-4000-8000-000000000a02' and person_id is null) then
    raise exception 'One place in the tree was given to two';
  end if;
  -- One who administered comes back only as a reader.
  perform public.set_member_role('00000000-0000-4000-8000-000000000a03','admin');
  perform public.revoke_member('00000000-0000-4000-8000-000000000a03');
  perform public.restore_member('00000000-0000-4000-8000-000000000a03');
  if (select role from public.family_memberships where user_id = '00000000-0000-4000-8000-000000000a03') is distinct from 'viewer' then
    raise exception 'The rights came back by themselves';
  end if;
  perform public.set_member_role('00000000-0000-4000-8000-000000000a03','admin');
  perform public.set_member_role('00000000-0000-4000-8000-000000000a03','viewer');
end
$taken$;
reset role;

-- The last administrator stays, whoever asks and by whatever way.
do $last$
declare
  v_call text;
begin
  foreach v_call in array array[
    $$update public.family_memberships set role = 'viewer' where user_id = '00000000-0000-4000-8000-000000000a01'$$,
    $$update public.family_memberships set user_id = '00000000-0000-4000-8000-000000000a04' where user_id = '00000000-0000-4000-8000-000000000a01'$$,
    $$delete from public.family_memberships where user_id = '00000000-0000-4000-8000-000000000a01'$$,
    $$delete from public.family_memberships$$,
    $$delete from auth.users where id = '00000000-0000-4000-8000-000000000a01'$$
  ] loop
    begin
      execute v_call;
      raise exception using errcode = 'XX001', message = 'The last administrator was lost: ' || v_call;
    exception when check_violation then null;
    end;
  end loop;
  -- Another place in the tree is not another role.
  update public.family_memberships set person_id = null where user_id = '00000000-0000-4000-8000-000000000a01';
  -- Two at once are also the last.
  update public.family_memberships set role = 'admin' where user_id = '00000000-0000-4000-8000-000000000a03';
  begin
    update public.family_memberships set role = 'viewer' where role = 'admin';
    raise exception using errcode = 'XX001', message = 'All the administrators left at once';
  exception when check_violation then null;
  end;
  -- While there is another, one may go.
  delete from public.family_memberships where user_id = '00000000-0000-4000-8000-000000000a01';
end
$last$;

do $grants$
begin
  if has_table_privilege('anon','public.family_former_members','SELECT')
     or has_table_privilege('authenticated','public.family_former_members','INSERT')
     or has_table_privilege('authenticated','public.family_former_members','UPDATE')
     or has_table_privilege('authenticated','public.family_former_members','DELETE')
     or has_function_privilege('anon','public.revoke_member(uuid)','EXECUTE')
     or has_function_privilege('authenticated','private.begin_member_change(uuid)','EXECUTE')
     or has_function_privilege('authenticated','private.take_turn_over_members()','EXECUTE')
     or has_function_privilege('authenticated','private.keep_one_administrator()','EXECUTE') then
    raise exception 'Unsafe grant';
  end if;
end
$grants$;
rollback;
