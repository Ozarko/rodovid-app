-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000801','contact-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000802','contact-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000803','contact-editor@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000804','contact-stranger@example.invalid', now());
insert into public.people(id, display_name) values
  ('synthetic_late','Synthetic Late'), ('synthetic_alive','Synthetic Alive'), ('synthetic_away','Synthetic Away');
insert into public.events(person_id, kind, date_text) values
  ('synthetic_late','DEAT','1999'), ('synthetic_alive','BIRT','2000'), ('synthetic_away','BIRT','2001');
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000801','admin',null),
  ('00000000-0000-4000-8000-000000000802','viewer','synthetic_alive'),
  ('00000000-0000-4000-8000-000000000803','editor','synthetic_away');
insert into public.person_contacts(id, person_id, kind, value) values
  ('00000000-0000-4000-8000-0000000008a1','synthetic_alive','email','synthetic@example.invalid'),
  ('00000000-0000-4000-8000-0000000008a2','synthetic_late','email','late@example.invalid');

do $values$
declare
  v_kind text;
  v_value text;
begin
  for v_kind, v_value in values
    ('phone','0000000000'), ('phone','+0000000000'), ('phone','+100'), ('phone','+10000000000;ext=1'), ('phone',E'+10000000000\n'),
    ('viber','synthetic'), ('whatsapp','https://example.org'), ('email','x'), ('email','x@example'), ('email','x@example.invalid?cc=y'),
    ('telegram','a b'), ('telegram','https://t.me/synthetic'), ('instagram','synthetic/../x'),
    ('facebook','https://example.org/synthetic'), ('facebook','http://www.facebook.com/synthetic'),
    ('facebook','https://www.facebook.com@example.org/x'),
    ('link','http://example.org'), ('link','javascript:alert(1)'), ('link','data:text/html,x'), ('link','//example.org'),
    ('link','https://me:secret@example.org/1'), ('link','https://localhost/1'), ('link','https://example.org/a b'),
    ('link',E'https://example.org/\njavascript:x'), ('link','https://example.org/"><script>'),
    ('link','https://example.org/' || repeat('a', 300)), ('passport','x'), ('','x'), ('phone','')
  loop
    if private.is_contact(v_kind, v_value) then raise exception 'Accepted a bad contact: % %', v_kind, v_value; end if;
  end loop;
  for v_kind, v_value in values
    ('phone','+10000000000'), ('viber','+10000000000'), ('whatsapp','+10000000000'), ('email','synthetic.one+x@example.invalid'),
    ('telegram','synthetic_one'), ('telegram','+10000000000'), ('instagram','synthetic.one'),
    ('facebook','https://www.facebook.com/synthetic.one'), ('facebook','https://www.facebook.com/profile.php?id=1'),
    ('link','https://example.org/synthetic?x=1#y')
  loop
    if not private.is_contact(v_kind, v_value) then raise exception 'Refused a good contact: % %', v_kind, v_value; end if;
  end loop;
  if private.is_contact(null, 'x') is distinct from false or private.is_contact('phone', null) is distinct from false then
    raise exception 'Nothing passed for a contact';
  end if;
  begin
    insert into public.person_contacts(person_id, kind, value) values ('synthetic_alive','link','javascript:alert(1)');
    raise exception using errcode = 'XX001', message = 'A script was stored';
  exception when check_violation then null;
  end;
end
$values$;

set local role anon;
do $anon$
begin
  begin
    perform 1 from public.person_contacts;
    raise exception using errcode = 'XX001', message = 'Anon read contacts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.remove_own_contact('00000000-0000-4000-8000-0000000008a1');
    raise exception using errcode = 'XX001', message = 'Anon removed a contact';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.keep_person_contact('synthetic_alive','{"to":{"kind":"phone","value":"+10000000000"}}');
    raise exception using errcode = 'XX001', message = 'Anon wrote a contact';
  exception when insufficient_privilege then null;
  end;
end
$anon$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000804',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000804","role":"authenticated"}',true);
do $stranger$
begin
  if exists(select 1 from public.person_contacts) then raise exception 'A stranger read contacts'; end if;
  begin
    perform public.submit_family_change_request('contact','synthetic_alive','{"to":{"kind":"phone","value":"+10000000000"}}');
    raise exception using errcode = 'XX001', message = 'A stranger proposed a contact';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.remove_own_contact('00000000-0000-4000-8000-0000000008a1');
    raise exception using errcode = 'XX001', message = 'A stranger removed a contact';
  exception when insufficient_privilege then null;
  end;
end
$stranger$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000803',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000803","role":"authenticated"}',true);
do $editor$
declare
  bad jsonb;
begin
  -- The living are seen, the departed are not.
  if (select string_agg(value, ',') from public.person_contacts) is distinct from 'synthetic@example.invalid' then
    raise exception 'An editor sees the wrong contacts';
  end if;
  begin
    insert into public.person_contacts(person_id, kind, value) values ('synthetic_alive','phone','+10000000001');
    raise exception using errcode = 'XX001', message = 'An editor wrote a contact directly';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.person_contacts set value = 'other@example.invalid';
    raise exception using errcode = 'XX001', message = 'An editor changed a contact directly';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.person_contacts;
    raise exception using errcode = 'XX001', message = 'An editor deleted contacts directly';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.keep_person_contact('synthetic_alive','{"to":{"kind":"phone","value":"+10000000000"}}');
    raise exception using errcode = 'XX001', message = 'An editor wrote without approval';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.remove_own_contact('00000000-0000-4000-8000-0000000008a1');
    raise exception using errcode = 'XX001', message = 'An editor removed a contact of another';
  exception when insufficient_privilege then null;
  end;
  foreach bad in array array[
    '{}', '{"to":null}', '{"to":"x"}', '{"to":{"kind":"phone"}}', '{"to":{"kind":"phone","value":"x"}}',
    '{"to":{"kind":"passport","value":"x"}}', '{"to":{"kind":"link","value":"javascript:alert(1)"}}',
    '{"to":{"kind":"phone","value":10000000000}}', '{"to":{"kind":"phone","value":"+10000000000","note":"x"}}',
    '{"to":{"kind":"phone","value":"+10000000000"},"evidence":"x"}',
    '{"to":{"kind":"phone","value":"+10000000000"},"remove":true}',
    '{"to":{"kind":"email","value":"synthetic@example.invalid"}}', '{"remove":true}',
    '{"id":"00000000-0000-4000-8000-0000000008a1","remove":true}',
    '{"was":{"kind":"phone","value":"x"},"to":{"kind":"phone","value":"+10000000000"}}'
  ]::jsonb[] loop
    begin
      perform public.submit_family_change_request('contact','synthetic_alive', bad);
      raise exception using errcode = 'XX001', message = 'Accepted a bad proposal: ' || bad::text;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform public.submit_family_change_request('contact','synthetic_late','{"to":{"kind":"phone","value":"+10000000000"}}');
    raise exception using errcode = 'XX001', message = 'Accepted a contact of the departed';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_family_change_request('contact','synthetic_away',
      '{"id":"00000000-0000-4000-8000-0000000008a1","was":{"kind":"email","value":"synthetic@example.invalid"},"remove":true}');
    raise exception using errcode = 'XX001', message = 'A contact was taken through another person';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.submit_family_change_request('contact','synthetic_alive',
      '{"id":"00000000-0000-4000-8000-0000000008a1","was":{"kind":"email","value":"wrong@example.invalid"},"remove":true}');
    raise exception using errcode = 'XX001', message = 'A proposal lied about what is kept';
  exception when serialization_failure then null;
  end;
  perform public.submit_family_change_request('contact','synthetic_alive','{"to":{"kind":"phone","value":"+10000000000"}}');
  perform public.submit_family_change_request('contact','synthetic_alive','{"to":{"kind":"telegram","value":"synthetic_one"}}');
  perform public.submit_family_change_request('contact','synthetic_alive',
    '{"id":"00000000-0000-4000-8000-0000000008a1","was":{"kind":"email","value":"synthetic@example.invalid"},"to":{"kind":"email","value":"new@example.invalid"}}');
  if (select count(*) from public.family_pending_changes()) <> 3 or (select count(*) from public.person_contacts) <> 1 then
    raise exception 'A contact did not wait for approval';
  end if;
end
$editor$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000802',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated"}',true);
do $viewer$
begin
  if (select count(*) from public.person_contacts) <> 1 then raise exception 'A viewer does not see contacts'; end if;
  if exists(select 1 from public.family_pending_changes()) or exists(select 1 from public.family_change_requests) then
    raise exception 'A waiting contact was seen by others';
  end if;
  begin
    perform public.keep_person_contact('synthetic_alive','{"to":{"kind":"phone","value":"+10000000000"}}');
    raise exception using errcode = 'XX001', message = 'A viewer wrote without approval';
  exception when insufficient_privilege then null;
  end;
end
$viewer$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000801',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000801","role":"authenticated"}',true);
do $admin$
begin
  perform public.review_family_change_request(
    (select id from public.family_change_requests where kind='contact' and proposed_changes #>> '{to,kind}'='phone'),'approved');
  perform public.review_family_change_request(
    (select id from public.family_change_requests where kind='contact' and proposed_changes #>> '{to,kind}'='telegram'),'rejected');
  if (select count(*) from public.person_contacts where person_id='synthetic_alive') <> 2
     or not exists(select 1 from public.person_contacts where kind='phone' and value='+10000000000') then
    raise exception 'The decision about a contact was not carried out';
  end if;
  if exists(select 1 from public.family_change_requests where kind='contact' and status <> 'pending'
      and (proposed_changes::text like '%+10000000000%' or proposed_changes::text like '%synthetic_one%')) then
    raise exception 'The history keeps a contact';
  end if;
  -- Without waiting, and with the same checks.
  perform public.keep_person_contact('synthetic_away','{"to":{"kind":"instagram","value":"synthetic.one"}}');
  begin
    perform public.keep_person_contact('synthetic_late','{"to":{"kind":"phone","value":"+10000000000"}}');
    raise exception using errcode = 'XX001', message = 'An administrator kept a contact of the departed';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.keep_person_contact('synthetic_away','{"to":{"kind":"link","value":"http://example.org"}}');
    raise exception using errcode = 'XX001', message = 'An administrator kept a bad contact';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.person_contacts(person_id, kind, value) values ('synthetic_alive','phone','+10000000002');
    raise exception using errcode = 'XX001', message = 'An administrator went past the checks';
  exception when insufficient_privilege then null;
  end;
end
$admin$;

-- People take their own contacts away at once, together with what waits about them.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000802',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated"}',true);
do $own$
begin
  begin
    perform public.remove_own_contact((select id from public.person_contacts where person_id='synthetic_away'));
    raise exception using errcode = 'XX001', message = 'A viewer removed a contact of another';
  exception when insufficient_privilege then null;
  end;
  perform public.remove_own_contact('00000000-0000-4000-8000-0000000008a1');
  if exists(select 1 from public.person_contacts where kind='email') then
    raise exception 'A contact outlived its owner''s will';
  end if;
end
$own$;
reset role;
do $erased$
begin
  if exists(select 1 from public.family_change_requests where kind='contact' and status='pending') then
    raise exception 'A proposal still keeps an erased contact';
  end if;
  insert into public.hidden_records(record_kind, record_id) values ('person','synthetic_away');
end
$erased$;
set local role authenticated;
do $away$
begin
  if exists(select 1 from public.person_contacts where person_id='synthetic_away') then
    raise exception 'Contacts of someone put away are still seen';
  end if;
end
$away$;
reset role;
do $grants$
begin
  if has_function_privilege('anon','public.keep_person_contact(text,jsonb)','EXECUTE')
     or has_function_privilege('anon','public.remove_own_contact(uuid)','EXECUTE')
     or has_function_privilege('anon','private.can_see_contacts(text)','EXECUTE')
     or has_function_privilege('authenticated','private.is_contact(text,text)','EXECUTE')
     or has_function_privilege('authenticated','private.check_contact(text,jsonb)','EXECUTE')
     or has_function_privilege('authenticated','private.apply_contact(text,jsonb,uuid)','EXECUTE')
     or has_function_privilege('authenticated','private.forget_contact(uuid,uuid)','EXECUTE')
     or has_table_privilege('anon','public.person_contacts','SELECT,INSERT,UPDATE,DELETE')
     or has_table_privilege('authenticated','public.person_contacts','INSERT,UPDATE,DELETE')
     or has_table_privilege('service_role','public.person_contacts','SELECT,INSERT,UPDATE,DELETE') then
    raise exception 'Unsafe grant';
  end if;
end
$grants$;
rollback;
