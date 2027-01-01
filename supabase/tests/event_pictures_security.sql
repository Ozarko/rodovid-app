-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000801','pictures-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000802','pictures-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000803','pictures-stranger@example.invalid', now());
insert into public.people(id, display_name, sex) values ('synthetic_alive','Synthetic Alive','F');
insert into public.events(id, person_id, kind, date_text) values ('synthetic_youth','synthetic_alive','BIRT','2000');
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000801','admin',null), ('00000000-0000-4000-8000-000000000802','viewer','synthetic_alive');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000803',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000803","role":"authenticated"}',true);
do $stranger$
begin
  perform public.submit_family_change_request('edit','synthetic_alive',
    '{"events":[{"kind":"EVEN","to":{"title":"x","date_text":"2010"},"picture":{"path":"x","description":"x"}}]}');
  raise exception using errcode = 'XX001', message = 'A stranger proposed a picture';
exception when insufficient_privilege then null;
end
$stranger$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000802',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated"}',true);
do $viewer$
declare
  bad jsonb;
  v_path constant text := 'proposals/00000000-0000-4000-8000-000000000802/00000000-0000-4000-8000-0000000008aa/full.webp';
  v_picture constant jsonb := jsonb_build_object('path', v_path, 'description', ' Synthetic class ');
  v_to constant jsonb := '{"title":"Synthetic school","date_text":"2010","place":null,"notes":null,"region":null}';
  v_good constant jsonb := jsonb_build_object('kind','EVEN','to',v_to,'picture',v_picture);
begin
  insert into storage.objects(bucket_id, name) values ('family-archive', v_path);
  foreach bad in array array[
    jsonb_build_array(v_good || '{"picture":null}'),
    jsonb_build_array(v_good || '{"picture":{"description":"x"}}'),
    jsonb_build_array(v_good || jsonb_build_object('picture', v_picture || '{"description":" "}')),
    jsonb_build_array(v_good || jsonb_build_object('picture', v_picture || '{"kind":"document"}')),
    jsonb_build_array(v_good || jsonb_build_object('picture', v_picture
      || '{"path":"proposals/00000000-0000-4000-8000-000000000801/00000000-0000-4000-8000-0000000008aa/full.webp"}')),
    jsonb_build_array(v_good || jsonb_build_object('to', v_to || '{"date_text":" "}')),
    jsonb_build_array(v_good, v_good),
    jsonb_build_array(v_good || '{"id":"synthetic_youth","kind":"BIRT"}')
  ] loop
    begin
      perform public.submit_family_change_request('edit','synthetic_alive', jsonb_build_object('events', bad));
      raise exception using errcode = 'XX001', message = 'Accepted a bad picture: ' || left(bad::text, 300);
    exception when invalid_parameter_value then null;
    end;
  end loop;
  perform public.submit_family_change_request('edit','synthetic_alive', jsonb_build_object('events', jsonb_build_array(v_good)));
  if exists(select 1 from public.photos where path = v_path) then
    raise exception 'A picture was kept before approval';
  end if;
end
$viewer$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000801',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000801","role":"authenticated"}',true);
do $admin$
begin
  perform public.review_family_change_request(q.id,'approved') from public.family_change_requests q
    where q.requested_by = '00000000-0000-4000-8000-000000000802' and q.status = 'pending';
  if not exists(
    select 1 from public.photos f
    join public.photo_events pe on pe.photo_id = f.id join public.events e on e.id = pe.event_id
    join public.event_details d on d.event_id = e.id join public.photo_people pp on pp.photo_id = f.id
    where f.id = '00000000-0000-4000-8000-0000000008aa' and f.kind = 'photo' and f.description = 'Synthetic class'
      and f.date_text = '2010' and d.title = 'Synthetic school' and e.person_id = 'synthetic_alive'
      and pp.person_id = 'synthetic_alive') then
    raise exception 'The picture did not reach its event';
  end if;
end
$admin$;
reset role;
do $grants$
begin
  if has_function_privilege('authenticated','private.check_event_picture(text,uuid,jsonb)','EXECUTE')
     or has_function_privilege('authenticated','private.keep_event_picture(jsonb,text)','EXECUTE')
     or has_function_privilege('authenticated','private.keep_document(jsonb,text,text)','EXECUTE')
     or has_function_privilege('authenticated','private.check_family_change(text,text,uuid,jsonb)','EXECUTE') then
    raise exception 'Unsafe grant';
  end if;
end
$grants$;
rollback;
