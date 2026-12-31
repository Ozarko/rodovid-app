-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000501','links-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000502','links-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000503','links-stranger@example.invalid', now());
insert into public.people(id, display_name, sex) values
  ('synthetic_late','Synthetic Late','M'), ('synthetic_alive','Synthetic Alive','F');
insert into public.events(id, person_id, kind, date_text, place, notes) values
  ('synthetic_birth','synthetic_late','BIRT','1850','Synthetic Place','Synthetic notes'),
  ('synthetic_youth','synthetic_alive','BIRT','2000',null,null);
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000501','admin',null),
  ('00000000-0000-4000-8000-000000000502','viewer','synthetic_alive');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000503',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000503","role":"authenticated"}',true);
do $stranger$
begin
  perform public.submit_family_change_request('edit','synthetic_late',
    '{"evidence":"x","person":{},"document":{"url":"https://example.org/1","description":"x"}}');
  raise exception using errcode = 'XX001', message = 'A stranger proposed a link';
exception when insufficient_privilege then null;
end
$stranger$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000502',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000502","role":"authenticated"}',true);
do $viewer$
declare
  bad jsonb;
  v_paper constant text := 'proposals/00000000-0000-4000-8000-000000000502/00000000-0000-4000-8000-0000000005aa/full.webp';
  v_same constant jsonb := '{"evidence":"x","events":[{"id":"synthetic_birth","kind":"BIRT",
    "was":{"date_text":"1850","place":"Synthetic Place","notes":"Synthetic notes","region":null},
    "to":{"date_text":"1850","place":"Synthetic Place","notes":"Synthetic notes","region":null}}]}';
begin
  foreach bad in array array[
    '{"description":"x"}',
    '{"url":null,"description":"x"}',
    '{"url":"","description":"x"}',
    '{"url":"https://example.org/1"}',
    '{"url":"https://example.org/1","description":" "}',
    '{"url":"javascript:alert(1)","description":"x"}',
    '{"url":"data:text/html,x","description":"x"}',
    '{"url":"ftp://example.org/1","description":"x"}',
    '{"url":"//example.org/1","description":"x"}',
    '{"url":"https://me:secret@example.org/1","description":"x"}',
    '{"url":"https://localhost/1","description":"x"}',
    '{"url":"https://example.org/a b","description":"x"}',
    '{"url":"https://example.org/\njavascript:x","description":"x"}',
    '{"url":"https://example.org/\"><script>","description":"x"}',
    '{"url":{"href":"https://example.org"},"description":"x"}',
    '{"url":"https://example.org/1","description":"x","source_id":"x"}',
    '{"url":"https://example.org/1","path":"synthetic/scan.webp","description":"x"}'
  ]::jsonb[] || jsonb_build_object('url', 'https://example.org/' || repeat('a', 2000), 'description', 'x') loop
    begin
      perform public.submit_family_change_request('edit','synthetic_late', v_same || jsonb_build_object('document', bad));
      raise exception using errcode = 'XX001', message = 'Accepted a bad link: ' || left(bad::text, 200);
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform public.submit_family_change_request('edit','synthetic_alive',
      '{"evidence":"x","person":{},"document":{"url":"https://example.org/1","description":"x"}}');
    raise exception using errcode = 'XX001', message = 'Accepted a link about the living';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.citations(person_id, source_text, page) values ('synthetic_late','x','https://example.org/direct');
    raise exception using errcode = 'XX001', message = 'A viewer wrote a proof directly';
  exception when insufficient_privilege then null;
  end;

  insert into storage.objects(bucket_id, name) values ('family-archive', v_paper);
  -- A link alone for an event, for the person, and beside a new relative. Then a link together with a file.
  perform public.submit_family_change_request('edit','synthetic_late',
    v_same || '{"document":{"url":"https://www.example.org/ark:/1/3:1:A-B?i=12&cat=3","description":" Synthetic event record "}}');
  perform public.submit_family_change_request('edit','synthetic_late',
    '{"evidence":"x","person":{},"document":{"url":"https://example.org/person","description":"Synthetic person record"}}');
  perform public.submit_family_change_request('relative','synthetic_late',
    '{"evidence":"x","link":"child","name":"Synthetic Child","events":[{"kind":"BIRT","date_text":"1880"}],
      "document":{"url":"https://example.org/child","description":"Synthetic child record"}}');
  perform public.submit_family_change_request('edit','synthetic_late',
    jsonb_build_object('evidence','x','events','[{"kind":"BURI","to":{"date_text":"1920","place":null,"notes":null}}]'::jsonb,
      'document', jsonb_build_object('url','https://example.org/both','path',v_paper,'description','Synthetic both')));
  if exists(select 1 from public.citations where page like 'https://%example.org/%') then
    raise exception 'A link was kept before approval';
  end if;
end
$viewer$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000501',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000501","role":"authenticated"}',true);
do $admin$
declare
  v_id uuid;
begin
  for v_id in select id from public.family_change_requests
    where requested_by = '00000000-0000-4000-8000-000000000502' and status = 'pending' loop
    perform public.review_family_change_request(v_id,'approved');
  end loop;
  if (select count(*) from public.citations where page like 'https://%example.org/%') <> 4 then
    raise exception 'Expected four links';
  end if;
  if not exists(select 1 from public.citations where event_id = 'synthetic_birth' and person_id is null and source_id is null
      and page = 'https://www.example.org/ark:/1/3:1:A-B?i=12&cat=3' and source_text = 'Synthetic event record') then
    raise exception 'A link did not reach its event';
  end if;
  if not exists(select 1 from public.events where id = 'synthetic_birth' and date_text = '1850'
      and place = 'Synthetic Place' and notes = 'Synthetic notes') then
    raise exception 'A link changed its event';
  end if;
  if not exists(select 1 from public.citations where person_id = 'synthetic_late' and event_id is null and page = 'https://example.org/person')
     or not exists(select 1 from public.citations c join public.people p on p.id = c.person_id
       where p.display_name = 'Synthetic Child' and c.page = 'https://example.org/child') then
    raise exception 'A link did not reach its person';
  end if;
  if not exists(select 1 from public.citations c join public.events e on e.id = c.event_id
       join public.photo_events pe on pe.event_id = e.id join public.photos f on f.id = pe.photo_id
       where e.kind = 'BURI' and c.page = 'https://example.org/both' and f.description = 'Synthetic both') then
    raise exception 'A link and its file did not stay together';
  end if;
end
$admin$;
reset role;
do $grants$
begin
  if has_function_privilege('authenticated','private.check_ground(text,text,uuid,jsonb)','EXECUTE')
     or has_function_privilege('authenticated','private.keep_document(jsonb,text,text)','EXECUTE')
     or has_function_privilege('anon','private.keep_document(jsonb,text,text)','EXECUTE') then
    raise exception 'Unsafe grant';
  end if;
end
$grants$;
rollback;
