-- Synthetic rows only. Everything is rolled back.
begin;
insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000701','vows-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000702','vows-silent@example.invalid', null),
  ('00000000-0000-4000-8000-000000000703','vows-reader@example.invalid', now());
insert into public.people(id, display_name) values ('synthetic_v1','V1'), ('synthetic_v2','V2'), ('synthetic_v3','V3');
insert into public.families(id) values ('synthetic_vf');
insert into public.family_members(family_id, person_id, role, position) values
  ('synthetic_vf','synthetic_v1','husband',0), ('synthetic_vf','synthetic_v2','wife',0);
insert into public.family_memberships(user_id, role) values ('00000000-0000-4000-8000-000000000701','admin');
insert into public.family_invitation_links(token_hash, person_id, role, created_by) values
  (repeat('7',64),'synthetic_v1','viewer','00000000-0000-4000-8000-000000000701'),
  (repeat('8',64),'synthetic_v2','viewer','00000000-0000-4000-8000-000000000701');
do $test$
declare
  v_user uuid := '00000000-0000-4000-8000-000000000701';
  v_link record;
  v_edit text;
begin
  if has_function_privilege('authenticated','public.reserve_family_link(text,text)','EXECUTE')
     or has_function_privilege('anon','public.reserve_family_link(text,text)','EXECUTE')
     or has_function_privilege('authenticated','private.check_family_edit(text,uuid,jsonb)','EXECUTE') then
    raise exception 'Unsafe grant';
  end if;
  -- Nobody opened the first letter, so a second one may go.
  select * into v_link from public.reserve_family_link(repeat('7',64), 'vows-silent@example.invalid');
  if v_link.person_id is distinct from 'synthetic_v1' then raise exception 'A silent address is locked'; end if;
  perform public.finalize_family_link(v_link.reservation_id, '00000000-0000-4000-8000-000000000702');
  begin
    perform public.reserve_family_link(repeat('8',64), 'vows-reader@example.invalid');
    raise exception using errcode = 'XX001', message = 'A confirmed account was invited';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.reserve_family_link(repeat('8',64), 'vows-silent@example.invalid');
    raise exception using errcode = 'XX001', message = 'Two invitations wait for one address';
  exception when insufficient_privilege or unique_violation then null;
  end;
  perform private.check_family_edit('synthetic_v1', v_user,
    '{"evidence":"x","events":[{"kind":"MARR","family_id":"synthetic_vf","to":{"title":"Вінчання","date_text":"1950"}}]}');
  perform private.check_family_edit('synthetic_v1', v_user,
    '{"evidence":"x","events":[{"kind":"MARR","family_id":"synthetic_vf","to":{"date_text":"1950"}}]}');
  foreach v_edit in array array[
    '{"evidence":"x","events":[{"kind":"MARR","family_id":"synthetic_vf","to":{"title":"Інше"}}]}',
    '{"evidence":"x","events":[{"kind":"BIRT","to":{"title":"Вінчання"}}]}',
    '{"evidence":"x","events":[{"kind":"EVEN","to":{"date_text":"1950"}}]}'] loop
    begin
      perform private.check_family_edit('synthetic_v1', v_user, v_edit::jsonb);
      raise exception using errcode = 'XX001', message = 'A wrong name was accepted';
    exception when invalid_parameter_value then null;
    end;
  end loop;
end
$test$;
rollback;
