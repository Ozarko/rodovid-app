-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000701','paper-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000702','paper-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000703','paper-editor@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000704','paper-stranger@example.invalid', now());
insert into public.people(id, display_name, sex) values
  ('synthetic_late','Synthetic Late','M'), ('synthetic_alive','Synthetic Alive','F');
insert into public.events(id, person_id, kind, date_text) values
  ('synthetic_birth','synthetic_late','BIRT','1850'), ('synthetic_youth','synthetic_alive','BIRT','2000');
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000701','admin',null),
  ('00000000-0000-4000-8000-000000000702','viewer','synthetic_alive'),
  ('00000000-0000-4000-8000-000000000703','editor',null);

set local role anon;
do $anon$
declare
  t text;
begin
  foreach t in array array['paper_kinds','photo_papers'] loop
    begin
      execute format('select 1 from public.%I', t);
      raise exception using errcode = 'XX001', message = 'Anon read ' || t;
    exception when insufficient_privilege then null;
    end;
  end loop;
end
$anon$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000704',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000704","role":"authenticated"}',true);
do $stranger$
begin
  if exists(select 1 from public.paper_kinds) or exists(select 1 from public.photo_papers) then
    raise exception 'A stranger read about documents';
  end if;
  perform public.submit_family_change_request('edit','synthetic_alive',
    '{"person":{},"document":{"url":"https://example.org/1","description":"x","paper":"diploma"}}');
  raise exception using errcode = 'XX001', message = 'A stranger proposed a document';
exception when insufficient_privilege then null;
end
$stranger$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000702',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000702","role":"authenticated"}',true);
do $viewer$
declare
  bad jsonb;
  v_folder constant text := 'proposals/00000000-0000-4000-8000-000000000702/00000000-0000-4000-8000-0000000007';
  v_photo constant jsonb := jsonb_build_object('id','00000000-0000-4000-8000-0000000007bb','path', v_folder || 'bb/full.webp','was',null,
    'to','{"kind":"document","description":"Synthetic award","date_text":"2015","events":["synthetic_youth"],"people":[{"id":"synthetic_alive"}]}'::jsonb);
begin
  if (select count(*) from public.paper_kinds) = 0
     or exists(select 1 from public.paper_kinds where kind in ('passport','id','tax','medical','bank','military')) then
    raise exception 'The list of documents is wrong';
  end if;
  insert into storage.objects(bucket_id, name) values
    ('family-archive', v_folder || 'aa/full.webp'), ('family-archive', v_folder || 'aa/preview.webp'),
    ('family-archive', v_folder || 'bb/full.webp'), ('family-archive', v_folder || 'cc/full.webp');
  -- Without a kind, or with one that is not on the list, nothing is taken.
  foreach bad in array array[
    '{}', '{"paper":null}', '{"paper":""}', '{"paper":"passport"}', '{"paper":"id"}', '{"paper":"tax"}',
    '{"paper":"medical"}', '{"paper":"bank"}', '{"paper":"military"}', '{"paper":"Diploma"}',
    '{"paper":["diploma"]}', '{"paper":{"kind":"diploma"}}', '{"paper":"diploma","number":"x"}'
  ]::jsonb[] loop
    begin
      perform public.submit_family_change_request('edit','synthetic_alive', jsonb_build_object('person','{}'::jsonb,
        'document', jsonb_build_object('path', v_folder || 'aa/full.webp','description','x') || bad));
      raise exception using errcode = 'XX001', message = 'Accepted a document of the living: ' || bad::text;
    exception when invalid_parameter_value then null;
    end;
    continue when bad ? 'number';
    begin
      perform public.submit_family_change_request('photo','synthetic_alive', jsonb_set(v_photo, '{to}', (v_photo -> 'to') || bad));
      raise exception using errcode = 'XX001', message = 'Accepted a picture of a document: ' || bad::text;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  -- Only a document of the living has a kind.
  begin
    perform public.submit_family_change_request('photo','synthetic_alive',
      jsonb_set(v_photo, '{to}', (v_photo -> 'to') || '{"kind":"photo","paper":"diploma"}'));
    raise exception using errcode = 'XX001', message = 'A photograph was named a diploma';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_family_change_request('edit','synthetic_late',
      '{"evidence":"x","person":{},"document":{"url":"https://example.org/1","description":"x","paper":"diploma"}}');
    raise exception using errcode = 'XX001', message = 'The documents of the departed have changed';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.photo_papers(photo_id, kind) values ('00000000-0000-4000-8000-0000000007bb','diploma');
    raise exception using errcode = 'XX001', message = 'A viewer wrote a kind directly';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.paper_kinds(kind, position) values ('passport', 99);
    raise exception using errcode = 'XX001', message = 'A viewer widened the list';
  exception when insufficient_privilege then null;
  end;

  perform public.submit_family_change_request('edit','synthetic_alive', jsonb_build_object(
    'events','[{"id":"synthetic_youth","kind":"BIRT","was":{"date_text":"2000"},"to":{"date_text":"2000"}}]'::jsonb,
    'document', jsonb_build_object('path', v_folder || 'aa/full.webp','description','Synthetic certificate','paper','birth')));
  perform public.submit_family_change_request('photo','synthetic_alive', jsonb_set(v_photo, '{to,paper}', '"award"'));
  perform public.submit_family_change_request('relative','synthetic_alive', jsonb_build_object('link','child','name','Synthetic Child',
    'document', jsonb_build_object('path', v_folder || 'cc/full.webp','description','Synthetic other','paper','other')));
  perform public.submit_family_change_request('edit','synthetic_late',
    '{"evidence":"x","person":{},"document":{"url":"https://example.org/late","description":"Synthetic record"}}');
  if (select count(*) from public.family_pending_changes()) <> 4 then
    raise exception 'An author does not see their own documents';
  end if;
  if exists(select 1 from public.photos where path like v_folder || '%') or exists(select 1 from public.photo_papers) then
    raise exception 'A document was kept before approval';
  end if;
  begin
    perform public.review_family_change_request((select id from public.family_pending_changes() where kind = 'photo'),'approved');
    raise exception using errcode = 'XX001', message = 'A viewer approved their own document';
  exception when insufficient_privilege then null;
  end;
end
$viewer$;

-- Until the decision nobody else sees the words, the file or its small copy.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000703',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000703","role":"authenticated"}',true);
do $editor$
begin
  if (select count(*) from public.family_pending_changes()) <> 1
     or exists(select 1 from public.family_pending_changes() where person_id = 'synthetic_alive')
     or exists(select 1 from public.family_change_requests)
     or exists(select 1 from storage.objects where name like 'proposals/00000000-0000-4000-8000-000000000702/%') then
    raise exception 'A waiting document of the living was seen by others';
  end if;
end
$editor$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000701',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000701","role":"authenticated"}',true);
do $admin$
declare
  v_id uuid;
begin
  if (select count(*) from public.family_pending_changes()) <> 4 then
    raise exception 'An administrator does not see what to decide';
  end if;
  for v_id in select id from public.family_change_requests
    where requested_by = '00000000-0000-4000-8000-000000000702' and status = 'pending' loop
    perform public.review_family_change_request(v_id,'approved');
  end loop;
  if (select string_agg(q.kind, ',' order by q.kind) from public.photo_papers q join public.photos f on f.id = q.photo_id
      where f.kind = 'document') is distinct from 'award,birth,other' then
    raise exception 'The kinds of documents were lost';
  end if;
  -- Turned into a photograph, it is no longer a document of any kind.
  v_id := public.submit_family_change_request('photo','synthetic_alive', jsonb_build_object(
    'id','00000000-0000-4000-8000-0000000007bb',
    'was','{"revision":1,"kind":"document","description":"Synthetic award","date_text":"2015","events":["synthetic_youth"],"people":["synthetic_alive"],"names":[]}'::jsonb,
    'to','{"kind":"photo","description":"Synthetic award","date_text":"2015","events":["synthetic_youth"],"people":[]}'::jsonb));
  perform public.review_family_change_request(v_id,'approved');
  if exists(select 1 from public.photo_papers where photo_id = '00000000-0000-4000-8000-0000000007bb') then
    raise exception 'A photograph kept the kind of a document';
  end if;
end
$admin$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000703',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000703","role":"authenticated"}',true);
do $approved$
begin
  if (select count(*) from storage.objects where name like 'proposals/00000000-0000-4000-8000-000000000702/%aa/%') <> 2
     or (select count(*) from public.photo_papers) <> 2 then
    raise exception 'An approved document stays hidden';
  end if;
end
$approved$;
reset role;

-- Read records are still not kept about the living, whatever documents they have.
do $readings$
begin
  insert into public.readings(id, languages, original, translation) values ('synthetic_reading','{uk}','x','x');
  insert into public.citations(id, person_id, source_text) values ('synthetic_citation','synthetic_alive','x');
  insert into public.citation_readings(citation_id, reading_id, fits) values ('synthetic_citation','synthetic_reading','yes');
  raise exception using errcode = 'XX001', message = 'Kept a reading of the living';
exception when invalid_parameter_value then null;
end
$readings$;
do $grants$
begin
  if has_function_privilege('authenticated','private.require_paper(jsonb)','EXECUTE')
     or has_function_privilege('authenticated','private.check_ground(text,text,uuid,jsonb)','EXECUTE')
     or has_function_privilege('authenticated','private.keep_document(jsonb,text,text)','EXECUTE')
     or has_function_privilege('authenticated','private.check_photo(uuid,jsonb)','EXECUTE')
     or has_function_privilege('authenticated','private.apply_photo(uuid,jsonb)','EXECUTE')
     or has_function_privilege('anon','public.family_pending_changes()','EXECUTE')
     or has_table_privilege('authenticated','public.photo_papers','INSERT,UPDATE,DELETE')
     or has_table_privilege('authenticated','public.paper_kinds','INSERT,UPDATE,DELETE') then
    raise exception 'Unsafe grant';
  end if;
end
$grants$;
rollback;
