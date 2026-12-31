-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000301','edit-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000302','edit-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000303','edit-other@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000304','edit-stranger@example.invalid', now());
insert into public.people(id, display_name, notes) values
  ('synthetic_a','Synthetic A','Old notes'), ('synthetic_b','Synthetic B',null), ('synthetic_c','Synthetic C',null),
  ('synthetic_d','Synthetic D',null), ('synthetic_e','Synthetic E',null);
insert into public.families(id) values ('synthetic_own'), ('synthetic_parents'), ('synthetic_young');
insert into public.family_members(family_id, person_id, role, position) values
  ('synthetic_own','synthetic_a','husband',0), ('synthetic_own','synthetic_b','wife',0),
  ('synthetic_young','synthetic_e','wife',0), ('synthetic_young','synthetic_d','child',0),
  ('synthetic_parents','synthetic_c','husband',0), ('synthetic_parents','synthetic_a','child',0);
insert into public.events(id, person_id, family_id, kind, date_text, place) values
  ('synthetic_birth','synthetic_a',null,'BIRT','1900','Synthetic place'),
  ('synthetic_youth','synthetic_d',null,'BIRT','22 AUG 1990',null),
  ('synthetic_wedding',null,'synthetic_own','MARR','1925',null),
  ('synthetic_elders',null,'synthetic_parents','MARR','1899',null);
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000301','admin',null),
  ('00000000-0000-4000-8000-000000000302','viewer','synthetic_b'),
  ('00000000-0000-4000-8000-000000000303','editor',null);
insert into public.person_addresses(id, person_id, address) values
  ('00000000-0000-4000-8000-0000000003ab','synthetic_c','Synthetic hut');
insert into public.photos(id, path, description, date_text) values
  ('00000000-0000-4000-8000-0000000003dd','synthetic/scan.webp','Untold','1901');
insert into public.photo_events(photo_id, event_id) values ('00000000-0000-4000-8000-0000000003dd','synthetic_birth');
insert into public.photo_people(photo_id, person_id) values ('00000000-0000-4000-8000-0000000003dd','synthetic_a'), ('00000000-0000-4000-8000-0000000003dd','synthetic_b');
insert into storage.objects(bucket_id, name) values
  ('family-archive','proposals/00000000-0000-4000-8000-000000000302/00000000-0000-4000-8000-0000000003aa/full.webp'),
  ('family-archive','proposals/00000000-0000-4000-8000-000000000302/00000000-0000-4000-8000-0000000003aa/preview.webp');

do $kinds$
begin
  begin
    insert into public.events(person_id, kind) values ('synthetic_a','MARR');
    raise exception using errcode = 'XX001', message = 'A marriage of one person was stored';
  exception when check_violation then null;
  end;
  begin
    insert into public.events(person_id, kind) values ('synthetic_a','PARTY');
    raise exception using errcode = 'XX001', message = 'An unknown kind of event was stored';
  exception when check_violation then null;
  end;
end
$kinds$;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000302',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000302","role":"authenticated"}',true);
do $viewer$
declare
  v_edit constant jsonb := '{"evidence":"Synthetic","person":{"display_name":{"was":"Synthetic A","to":"Synthetic A2"}},
    "events":[{"id":"synthetic_birth","kind":"BIRT","was":{"date_text":"1900","place":"Synthetic place","notes":null},
      "to":{"date_text":"2 FEB 1901","place":"Synthetic place","notes":null}},
      {"id":"synthetic_wedding","kind":"MARR","was":{"date_text":"1925","place":null,"notes":null},
      "to":{"date_text":"1926","place":null,"notes":null}},
      {"kind":"DEAT","to":{"date_text":"1980","place":"","notes":null}},
      {"kind":"EVEN","to":{"title":"Synthetic army","region":"Synthetic flood","date_text":"1921","place":null,"notes":null}}],
      "addresses":[{"to":{"address":"Synthetic street 1","from_date":"1930","to_date":null}},{"to":{"address":"Synthetic street 2"}}]}';
  v_photo constant jsonb := '{"id":"00000000-0000-4000-8000-0000000003aa","path":"proposals/00000000-0000-4000-8000-000000000302/00000000-0000-4000-8000-0000000003aa/full.webp",
    "was":null,"to":{"kind":"photo","description":"Synthetic picnic","date_text":"1950","events":["synthetic_wedding","synthetic_birth"],
    "people":[{"id":"synthetic_a","x":0.25,"y":0.5},{"id":"synthetic_b","x":null,"y":null},{"name":"Synthetic neighbour","x":0.75,"y":0.5}]}}';
  bad jsonb;
  v_kind text;
  v_person text;
  v_id uuid;
begin
  v_id := public.submit_family_change_request('edit','synthetic_a',v_edit);
  if not exists(select 1 from public.people where id='synthetic_a' and display_name='Synthetic A') then
    raise exception 'A proposal changed the record';
  end if;
  begin
    perform public.review_family_change_request(v_id,'approved');
    raise exception 'Viewer approved an edit';
  exception when insufficient_privilege then null;
  end;
  foreach bad in array array[
    '{"person":{"display_name":{"was":"Synthetic A","to":"X"}}}',
    '{"evidence":"x"}',
    '{"evidence":"x","person":{"display_name":{"was":"Synthetic A","to":" "}}}',
    '{"evidence":"x","person":{"sex":{"was":null,"to":"M"}}}',
    '{"evidence":"x","people":{}}',
    '{"evidence":"x","events":[{"kind":"NOTE","to":{}}]}',
    '{"evidence":"x","events":[{"id":"synthetic_elders","kind":"MARR","was":{},"to":{}}]}',
    '{"evidence":"x","events":[{"kind":"MARR","family_id":"synthetic_parents","to":{"date_text":"1890"}}]}',
    '{"evidence":"x","photos":[]}',
    '{"evidence":"x","events":[{"id":"synthetic_birth","kind":"BIRT","was":{},"to":{},"remove":true}]}',
    '{"evidence":"x","events":[{"kind":"BIRT","remove":true}]}',
    '{"evidence":"x","events":[{"kind":"EVEN","to":{"date_text":"1921"}}]}',
    '{"evidence":"x","addresses":[{"to":{"address":" "}}]}',
    '{"evidence":"x","addresses":[{"id":"00000000-0000-4000-8000-0000000003ab","to":{"address":"Not theirs"}}]}',
    '{"evidence":"x","addresses":[{"remove":true}]}',
    '{"evidence":"x","events":[{"kind":"RESI","to":{"title":"A name","date_text":"1921"}}]}'
  ]::jsonb[] loop
    begin
      perform public.submit_family_change_request('edit','synthetic_a',bad);
      raise exception using errcode = 'XX001', message = 'Accepted a bad edit: ' || bad::text;
    exception when invalid_parameter_value or insufficient_privilege then null;
    end;
  end loop;
  perform public.submit_family_change_request('photo','synthetic_a',v_photo);
  perform public.submit_family_change_request('relative','synthetic_c',
    '{"evidence":"x","link":"mother","name":"Synthetic Elder","events":[{"kind":"BIRT","date_text":"ABT 1850","place":""}]}');
  perform public.submit_family_change_request('relative','synthetic_a',
    '{"evidence":"x","link":"child","family_id":"synthetic_own","name":"Synthetic Child","sex":"F"}');
  -- Every bad proposal: its kind, the person it is about and what it says.
  for v_kind, v_person, bad in values
    ('note','synthetic_a','{"note":"x"}'::jsonb),
    ('edit','synthetic_missing','{"evidence":"x","person":{"notes":{"was":null,"to":"x"}}}'),
    ('relative','synthetic_a','{"link":"child","name":"X","events":[{"kind":"DEAT","date_text":"1980"}]}'),
    ('relative','synthetic_a','{"link":"child","name":"X","events":[{"kind":"BIRT","date_text":"ABT 1890"}]}'),
    ('relative','synthetic_a','{"evidence":"x","link":"uncle","name":"X"}'),
    ('relative','synthetic_a','{"evidence":"x","link":"child","name":" "}'),
    ('relative','synthetic_a','{"evidence":"x","link":"father","name":"X"}'),
    ('relative','synthetic_a','{"evidence":"x","link":"spouse","family_id":"synthetic_own","name":"X"}'),
    ('relative','synthetic_a','{"evidence":"x","link":"child","family_id":"synthetic_parents","name":"X"}'),
    ('relative','synthetic_c','{"evidence":"x","link":"sibling","name":"X"}'),
    ('relative','synthetic_a','{"evidence":"x","link":"child","name":"X","id":"synthetic_c"}'),
    ('photo','synthetic_a','{"id":"00000000-0000-4000-8000-0000000003ee","to":{"kind":"photo","description":"x","date_text":"1950","events":["synthetic_birth"],"people":[{"id":"synthetic_a"}]}}'),
    ('photo','synthetic_a','{"id":"00000000-0000-4000-8000-0000000003aa","path":"proposals/00000000-0000-4000-8000-000000000303/00000000-0000-4000-8000-0000000003aa/full.webp","to":{"kind":"photo","description":"x","date_text":"1950","events":["synthetic_birth"],"people":[{"id":"synthetic_a"}]}}'),
    ('photo','synthetic_a',jsonb_set(v_photo,'{id}','"00000000-0000-4000-8000-0000000003ee"')),
    ('photo','synthetic_a',v_photo #- '{path}'),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,events,0}','"synthetic_missing"')),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,events,0}','"synthetic_birth"')),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,kind}','"film"')),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,people,2,id}','"synthetic_c"')),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,events}','[]')),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,date_text}','null')),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,description}','""')),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,people,0,id}','"synthetic_missing"')),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,people,1,id}','"synthetic_a"')),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,people,0,x}','2')),
    ('photo','synthetic_a',jsonb_set(v_photo,'{to,people,0,x}','null')),
    ('photo','synthetic_a','{"id":"00000000-0000-4000-8000-0000000003dd","remove":true}'),
    ('portrait','synthetic_a','{"was":null,"path":null}'),
    ('portrait','synthetic_a','{"was":null,"path":"synthetic/scan.webp"}'),
    ('removal','synthetic_c','{}'),
    ('removal','synthetic_b','{"evidence":"x"}')
  loop
    begin
      perform public.submit_family_change_request(v_kind,v_person,bad);
      raise exception using errcode = 'XX001', message = 'Accepted a bad proposal: ' || v_kind || ' ' || bad::text;
    exception when invalid_parameter_value or insufficient_privilege then null;
    end;
  end loop;
  begin
    insert into public.photos(path, description, date_text) values ('synthetic/other.webp','x','1901');
    raise exception 'Viewer wrote a photograph';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.hidden_records(record_kind, record_id) values ('person','synthetic_a');
    raise exception 'Viewer hid a person';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.restore_hidden_record('person','synthetic_a');
    raise exception 'Viewer brought a record back';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from storage.objects where name like 'proposals/%0302/%') <> 2 then
    raise exception 'Author cannot see own photograph';
  end if;
  insert into storage.objects(bucket_id,name) values
    ('family-archive','proposals/00000000-0000-4000-8000-000000000302/00000000-0000-4000-8000-0000000003bb/full.webp');
  begin
    insert into storage.objects(bucket_id,name) values
      ('family-archive','proposals/00000000-0000-4000-8000-000000000303/00000000-0000-4000-8000-0000000003bb/full.webp');
    raise exception 'Viewer wrote into the folder of another member';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects(bucket_id,name) values ('family-archive','photos/synthetic/full.webp');
    raise exception 'Viewer wrote into the archive';
  exception when insufficient_privilege then null;
  end;
end
$viewer$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000303',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000303","role":"authenticated"}',true);
do $other$
begin
  -- An editor proposes like everyone else and cannot reach past the review.
  begin
    insert into storage.objects(bucket_id,name) values ('family-archive','photos/synthetic/full.webp');
    raise exception 'Editor wrote into the archive';
  exception when insufficient_privilege then null;
  end;
  if exists(select 1 from storage.objects where name like 'proposals/%0302/%') then
    raise exception 'A member saw a photograph that is not approved';
  end if;
  if exists(select 1 from public.family_change_requests where person_id='synthetic_a') then
    raise exception 'A member read the table of another member';
  end if;
  -- What waits is shown to the whole family, with the name of its author.
  if (select count(*) from public.family_pending_changes() where author='Synthetic B' and not mine
      and person_id in ('synthetic_a','synthetic_c')) <> 4 then
    raise exception 'The family does not see what is waiting';
  end if;
  begin
    perform public.withdraw_family_change_request((select id from public.family_pending_changes() where kind='edit' and person_id='synthetic_a'));
    raise exception 'A member withdrew the edit of another member';
  exception when invalid_parameter_value then null;
  end;
end
$other$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000304',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000304","role":"authenticated"}',true);
do $stranger$
begin
  if exists(select 1 from storage.objects where bucket_id='family-archive') then raise exception 'Nonmember saw files'; end if;
  if public.family_person_passed('synthetic_a') then raise exception 'Nonmember asked about a person'; end if;
  if exists(select 1 from public.family_pending_changes()) or exists(select 1 from public.photos)
     or exists(select 1 from public.photo_people) or exists(select 1 from public.photo_events) or exists(select 1 from public.event_details) or exists(select 1 from public.person_addresses) or exists(select 1 from public.portraits)
     or exists(select 1 from public.hidden_records) then
    raise exception 'Nonmember read the archive';
  end if;
  begin
    perform public.submit_family_change_request('removal','synthetic_c','{"evidence":"x"}');
    raise exception 'Nonmember proposed a change';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects(bucket_id,name) values
      ('family-archive','proposals/00000000-0000-4000-8000-000000000304/00000000-0000-4000-8000-0000000003bb/full.webp');
    raise exception 'Nonmember uploaded a file';
  exception when insufficient_privilege then null;
  end;
end
$stranger$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000301',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000301","role":"authenticated"}',true);
do $admin$
declare
  v_id uuid;
begin
  select id into strict v_id from public.family_change_requests where person_id='synthetic_a' and status='pending' and kind='edit';
  perform public.review_family_change_request(v_id,'approved');
  if not exists(select 1 from public.people where id='synthetic_a' and display_name='Synthetic A2' and notes='Old notes')
     or not exists(select 1 from public.events where id='synthetic_birth' and date_text='2 FEB 1901' and place='Synthetic place')
     or not exists(select 1 from public.events where id='synthetic_wedding' and date_text='1926')
     or not exists(select 1 from public.events where person_id='synthetic_a' and kind='DEAT' and date_text='1980' and place is null)
     or not exists(select 1 from public.events e join public.event_details d on d.event_id=e.id
       where e.person_id='synthetic_a' and e.kind='EVEN' and d.title='Synthetic army' and d.region='Synthetic flood')
     or (select count(*) from public.person_addresses where person_id='synthetic_a') <> 2
 then
    raise exception 'An approved edit was not applied in full';
  end if;
  for v_id in select id from public.family_change_requests where status='pending' and kind in ('photo','relative') loop
    perform public.review_family_change_request(v_id,'approved');
  end loop;
  if not exists(select 1 from public.photos where id='00000000-0000-4000-8000-0000000003aa' and description='Synthetic picnic' and date_text='1950')
     or (select count(*) from public.photo_people where photo_id='00000000-0000-4000-8000-0000000003aa') <> 3
     or (select count(*) from public.photo_events where photo_id='00000000-0000-4000-8000-0000000003aa') <> 2 then
    raise exception 'An approved photograph was not described in full';
  end if;
  if not exists(select 1 from public.family_members m join public.people p on p.id=m.person_id
       where m.family_id='synthetic_own' and m.role='child' and p.display_name='Synthetic Child' and p.sex='F')
     or not exists(select 1 from public.people p join public.family_members m on m.person_id=p.id and m.role='wife'
       join public.family_members c on c.family_id=m.family_id and c.role='child' and c.person_id='synthetic_c'
       join public.events e on e.person_id=p.id and e.kind='BIRT' and e.date_text='ABT 1850'
       where p.display_name='Synthetic Elder' and p.sex='F') then
    raise exception 'An approved relative did not join the family';
  end if;
  -- An address is taken away only by those who saw it as it is.
  v_id := public.submit_family_change_request('edit','synthetic_c',
    '{"evidence":"x","addresses":[{"id":"00000000-0000-4000-8000-0000000003ab","was":{"address":"Old hut"},"remove":true}]}');
  begin
    perform public.review_family_change_request(v_id,'approved');
    raise exception 'An outdated address was removed';
  exception when serialization_failure then null;
  end;
  perform public.review_family_change_request(v_id,'rejected');
  v_id := public.submit_family_change_request('edit','synthetic_c',
    '{"evidence":"x","addresses":[{"id":"00000000-0000-4000-8000-0000000003ab","was":{"address":"Synthetic hut"},"remove":true}]}');
  perform public.review_family_change_request(v_id,'approved');
  if not exists(select 1 from public.hidden_records where record_kind='address' and record_id='00000000-0000-4000-8000-0000000003ab') then
    raise exception 'An address was not put away';
  end if;
  -- A photograph that is already there is described anew, and an outdated view of it is refused.
  v_id := public.submit_family_change_request('photo','synthetic_a',
    '{"id":"00000000-0000-4000-8000-0000000003dd","was":{"revision":0,"kind":"photo","description":"Untold","date_text":"1901","events":["synthetic_birth"],"people":["synthetic_a","synthetic_b"],"names":[]},
      "to":{"kind":"photo","description":"Both of them","date_text":"1925","events":["synthetic_wedding"],"people":[{"id":"synthetic_a"}]}}');
  perform public.review_family_change_request(v_id,'approved');
  if (select count(*) from public.photo_people where photo_id='00000000-0000-4000-8000-0000000003dd') <> 1 then
    raise exception 'People on a photograph were not replaced';
  end if;
  v_id := public.submit_family_change_request('photo','synthetic_a',
    '{"id":"00000000-0000-4000-8000-0000000003dd","was":{"revision":0,"kind":"photo","description":"Untold","date_text":"1901","events":["synthetic_birth"],"people":["synthetic_a","synthetic_b"],"names":[]},
      "to":{"kind":"photo","description":"Late","date_text":"1925","events":["synthetic_birth"],"people":[{"id":"synthetic_a"}]}}');
  begin
    perform public.review_family_change_request(v_id,'approved');
    raise exception 'An outdated description was applied';
  exception when serialization_failure then null;
  end;
  perform public.review_family_change_request(v_id,'rejected');
  -- A portrait is set, replaced only by those who saw it, and taken back.
  insert into storage.objects(bucket_id,name) values
    ('family-archive','proposals/00000000-0000-4000-8000-000000000301/00000000-0000-4000-8000-0000000003cc/full.webp');
  v_id := public.submit_family_change_request('portrait','synthetic_c',
    '{"was":null,"path":"proposals/00000000-0000-4000-8000-000000000301/00000000-0000-4000-8000-0000000003cc/full.webp"}');
  perform public.review_family_change_request(v_id,'approved');
  v_id := public.submit_family_change_request('portrait','synthetic_c','{"was":"someone else","path":null}');
  begin
    perform public.review_family_change_request(v_id,'approved');
    raise exception 'An outdated portrait was applied';
  exception when serialization_failure then null;
  end;
  perform public.review_family_change_request(v_id,'rejected');
  -- Taking away hides, and hiding can be undone.
  v_id := public.submit_family_change_request('edit','synthetic_a',
    '{"evidence":"x","events":[{"id":"synthetic_birth","kind":"BIRT","remove":true,
      "was":{"date_text":"2 FEB 1901","place":"Synthetic place","notes":null}}]}');
  perform public.review_family_change_request(v_id,'approved');
  v_id := public.submit_family_change_request('photo','synthetic_a','{"evidence":"x","id":"00000000-0000-4000-8000-0000000003dd","remove":true}');
  perform public.review_family_change_request(v_id,'approved');
  v_id := public.submit_family_change_request('removal','synthetic_c','{"evidence":"x"}');
  perform public.review_family_change_request(v_id,'approved');
  if (select count(*) from public.hidden_records where (record_kind, record_id) in
       (('event','synthetic_birth'),('photo','00000000-0000-4000-8000-0000000003dd'),('person','synthetic_c'))) <> 3
     or not exists(select 1 from public.events where id='synthetic_birth')
     or not exists(select 1 from public.people where id='synthetic_c') then
    raise exception 'Hiding failed or destroyed a record';
  end if;
  perform public.restore_hidden_record('event','synthetic_birth');
  if exists(select 1 from public.hidden_records where record_id='synthetic_birth') then raise exception 'Nothing came back'; end if;
  v_id := public.submit_family_change_request('edit','synthetic_a','{"evidence":"x","person":{"notes":{"was":"Old notes","to":"x"}}}');
  perform public.withdraw_family_change_request(v_id);
  if exists(select 1 from public.family_change_requests where id=v_id) then raise exception 'An author could not withdraw'; end if;
  -- An edit made from an outdated record is refused and changes nothing.
  v_id := public.submit_family_change_request('edit','synthetic_a',
    '{"evidence":"x","person":{"notes":{"was":"Old notes","to":"New notes"}},
      "events":[{"id":"synthetic_birth","kind":"BIRT","was":{"date_text":"1900","place":"Synthetic place","notes":null},
      "to":{"date_text":"1903","place":null,"notes":null}}]}');
  begin
    perform public.review_family_change_request(v_id,'approved');
    raise exception 'An outdated edit was applied';
  exception when serialization_failure then null;
  end;
  if not exists(select 1 from public.people where id='synthetic_a' and notes='Old notes')
     or not exists(select 1 from public.family_change_requests where id=v_id and status='pending') then
    raise exception 'A refused edit left a trace';
  end if;
  perform public.review_family_change_request(v_id,'rejected','Synthetic reason');
end
$admin$;

-- The departed need a ground and may have a document. The living need none, and their documents are refused.
do $ground$
declare
  v_id uuid;
  v_paper constant text := 'proposals/00000000-0000-4000-8000-000000000301/00000000-0000-4000-8000-0000000003ff/full.webp';
  v_document constant jsonb := jsonb_build_object('document', jsonb_build_object('path', v_paper, 'description', 'Synthetic record'));
  v_kind text;
  v_person text;
  bad jsonb;
begin
  insert into storage.objects(bucket_id,name) values ('family-archive', v_paper);
  if not public.family_person_passed('synthetic_a') or not public.family_person_passed('synthetic_c')
     or public.family_person_passed('synthetic_d') or public.family_person_passed('synthetic_e')
     or public.family_person_passed('synthetic_missing') then
    raise exception 'The living and the departed were confused';
  end if;
  for v_kind, v_person, bad in values
    ('edit','synthetic_a','{"person":{"notes":{"was":"Old notes","to":"x"}}}'::jsonb),
    ('edit','synthetic_a','{"evidence":" ","person":{"notes":{"was":"Old notes","to":"x"}}}'),
    ('edit','synthetic_a','{"evidence":"x","person":{"notes":{"was":"Old notes","to":"x"}},"document":{"path":"synthetic/scan.webp","description":"x"}}'),
    ('edit','synthetic_a','{"evidence":"x","person":{"notes":{"was":"Old notes","to":"x"}}}' || jsonb_set(v_document,'{document,description}','" "')),
    ('edit','synthetic_d','{"evidence":"x","person":{"notes":{"was":null,"to":"x"}}}' || v_document),
    ('edit','synthetic_d','{"events":[{"kind":"DEAT","to":{"date_text":"2020"}}]}'),
    ('edit','synthetic_d','{"events":[{"id":"synthetic_youth","kind":"BIRT","was":{"date_text":"22 AUG 1990"},"remove":true}]}'),
    ('edit','synthetic_d','{"evidence":7,"person":{"notes":{"was":null,"to":"x"}}}'),
    ('relative','synthetic_d','{"evidence":"x","link":"child","name":"X"}' || v_document),
    ('photo','synthetic_d',jsonb_build_object('id','00000000-0000-4000-8000-0000000003ff','path',v_paper,'was',null,
      'to','{"kind":"document","description":"x","date_text":"1990","events":["synthetic_youth"],"people":[]}'::jsonb)),
    ('removal','synthetic_d','{}')
  loop
    begin
      perform public.submit_family_change_request(v_kind, v_person, bad);
      raise exception using errcode = 'XX001', message = 'Accepted without a ground: ' || v_kind || ' ' || bad::text;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  v_id := public.submit_family_change_request('edit','synthetic_d','{"person":{"notes":{"was":null,"to":"Synthetic life"}}}');
  perform public.review_family_change_request(v_id,'approved');
  v_id := public.submit_family_change_request('relative','synthetic_d','{"link":"child","name":"Synthetic Baby"}');
  perform public.review_family_change_request(v_id,'approved');
  v_id := public.submit_family_change_request('edit','synthetic_a',
    '{"evidence":"x","events":[{"kind":"BURI","to":{"date_text":"1981","place":null,"notes":null}}]}' || v_document);
  if exists(select 1 from public.photos where path = v_paper) then raise exception 'A document was kept before approval'; end if;
  perform public.review_family_change_request(v_id,'approved');
  if not exists(select 1 from public.people where id='synthetic_d' and notes='Synthetic life')
     or not exists(select 1 from public.people where display_name='Synthetic Baby')
     or not exists(select 1 from public.photos f join public.photo_events q on q.photo_id=f.id
       join public.events e on e.id=q.event_id join public.photo_people p on p.photo_id=f.id
       where f.path=v_paper and f.kind='document' and f.date_text='1981' and f.description='Synthetic record'
         and e.kind='BURI' and e.person_id='synthetic_a' and p.person_id='synthetic_a') then
    raise exception 'A document did not find its place';
  end if;
end
$ground$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000303',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000303","role":"authenticated"}',true);
do $approved$
begin
  if (select count(*) from storage.objects where name like 'proposals/%03aa/%') <> 2 then
    raise exception 'An approved photograph stays hidden';
  end if;
end
$approved$;
reset role;
do $grants$
begin
  if has_function_privilege('authenticated','private.apply_family_edit(text,uuid,jsonb)','EXECUTE')
     or has_function_privilege('authenticated','private.apply_relative(text,jsonb)','EXECUTE')
     or has_function_privilege('anon','public.family_pending_changes()','EXECUTE')
     or has_function_privilege('anon','public.restore_hidden_record(text,text)','EXECUTE')
     or has_function_privilege('anon','public.family_person_passed(text)','EXECUTE')
     or has_function_privilege('authenticated','private.keep_document(jsonb,text,text)','EXECUTE')
     or has_function_privilege('anon','public.submit_family_change_request(text,text,jsonb)','EXECUTE')
     or has_function_privilege('anon','private.can_see_archive_file(text)','EXECUTE') then
    raise exception 'Unsafe grant';
  end if;
end
$grants$;
rollback;
