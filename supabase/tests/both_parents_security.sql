-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000401','parents-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000402','parents-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000403','parents-stranger@example.invalid', now());
insert into public.people(id, display_name, sex) values
  ('synthetic_man','Synthetic Man','M'), ('synthetic_wife','Synthetic Wife','F'), ('synthetic_other','Synthetic Other','F'),
  ('synthetic_rival','Synthetic Rival','M'), ('synthetic_gone','Synthetic Gone','F'),
  ('synthetic_unsaid','Synthetic Unsaid',null), ('synthetic_mother','Synthetic Mother',null);
insert into public.families(id) values ('synthetic_pair'), ('synthetic_lone');
insert into public.family_members(family_id, person_id, role, position) values
  ('synthetic_pair','synthetic_man','husband',0), ('synthetic_pair','synthetic_wife','wife',0),
  ('synthetic_lone','synthetic_mother','wife',0);
insert into public.hidden_records(record_kind, record_id) values ('person','synthetic_gone');
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000401','admin',null),
  ('00000000-0000-4000-8000-000000000402','viewer','synthetic_man');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000403',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000403","role":"authenticated"}',true);
do $stranger$
begin
  perform public.submit_family_change_request('relative','synthetic_man','{"link":"child","partner_id":"synthetic_other","name":"X"}');
  raise exception using errcode = 'XX001', message = 'A stranger proposed a child';
exception when insufficient_privilege then null;
end
$stranger$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000402',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000402","role":"authenticated"}',true);
do $viewer$
declare
  bad jsonb;
begin
  foreach bad in array array[
    '{"link":"child","partner_id":"synthetic_man","name":"X"}',
    '{"link":"child","partner_id":"synthetic_rival","name":"X"}',
    '{"link":"child","partner_id":"synthetic_gone","name":"X"}',
    '{"link":"child","partner_id":"synthetic_missing","name":"X"}',
    '{"link":"child","partner_id":{"id":"synthetic_other"},"name":"X"}',
    '{"link":"child","partner_id":"synthetic_wife","family_id":"synthetic_pair","name":"X"}',
    '{"link":"spouse","partner_id":"synthetic_other","name":"X"}',
    '{"link":"father","partner_id":"synthetic_other","name":"X"}'
  ]::jsonb[] loop
    begin
      perform public.submit_family_change_request('relative','synthetic_man',bad);
      raise exception using errcode = 'XX001', message = 'Accepted a bad parent: ' || bad::text;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    -- Nobody wrote down the sex, but she is a wife in her family.
    perform public.submit_family_change_request('relative','synthetic_mother','{"link":"child","partner_id":"synthetic_other","name":"X"}');
    raise exception using errcode = 'XX001', message = 'Accepted two mothers';
  exception when invalid_parameter_value then null;
  end;
  perform public.submit_family_change_request('relative','synthetic_man','{"link":"child","partner_id":"synthetic_other","name":"Synthetic First","sex":"F"}');
  perform public.submit_family_change_request('relative','synthetic_man','{"link":"child","partner_id":"synthetic_other","name":"Synthetic Second","sex":"M"}');
  perform public.submit_family_change_request('relative','synthetic_man','{"link":"child","partner_id":"synthetic_wife","name":"Synthetic Third"}');
  perform public.submit_family_change_request('relative','synthetic_mother','{"link":"child","partner_id":"synthetic_rival","name":"Synthetic Fourth"}');
  perform public.submit_family_change_request('relative','synthetic_unsaid','{"link":"child","partner_id":"synthetic_rival","name":"Synthetic Fifth"}');
  perform public.submit_family_change_request('relative','synthetic_other','{"link":"child","name":"Synthetic Sixth"}');
  if exists(select 1 from public.people where display_name = 'Synthetic First') then raise exception 'A proposal changed the tree'; end if;
end
$viewer$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000401',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000401","role":"authenticated"}',true);
do $admin$
declare
  v_id uuid;
  v_child text;
  v_husband text;
  v_wife text;
begin
  for v_id in select id from public.family_change_requests
    where requested_by = '00000000-0000-4000-8000-000000000402' and status = 'pending' loop
    perform public.review_family_change_request(v_id,'approved');
  end loop;
  for v_child, v_husband, v_wife in values
    ('Synthetic First','synthetic_man','synthetic_other'), ('Synthetic Second','synthetic_man','synthetic_other'),
    ('Synthetic Third','synthetic_man','synthetic_wife'), ('Synthetic Fourth','synthetic_rival','synthetic_mother'),
    ('Synthetic Fifth','synthetic_rival','synthetic_unsaid'), ('Synthetic Sixth',null,'synthetic_other')
  loop
    if not exists(select 1 from public.people p join public.family_members c on c.person_id = p.id and c.role = 'child'
      where p.display_name = v_child
        and (select max(m.person_id) from public.family_members m where m.family_id = c.family_id and m.role = 'husband') is not distinct from v_husband
        and (select max(m.person_id) from public.family_members m where m.family_id = c.family_id and m.role = 'wife') is not distinct from v_wife) then
      raise exception 'Wrong parents of %', v_child;
    end if;
  end loop;
  if (select count(*) from public.family_members a join public.family_members b on b.family_id = a.family_id
      where a.person_id = 'synthetic_man' and b.person_id = 'synthetic_other') <> 1 then
    raise exception 'Two parents were given two families';
  end if;
  if not exists(select 1 from public.family_members m join public.people p on p.id = m.person_id
      where m.family_id = 'synthetic_pair' and p.display_name = 'Synthetic Third') then
    raise exception 'A known family was passed over';
  end if;
end
$admin$;
reset role;
do $grants$
begin
  if has_function_privilege('authenticated','private.place_of(text)','EXECUTE')
     or has_function_privilege('anon','private.place_of(text)','EXECUTE')
     or has_function_privilege('authenticated','private.check_relative(text,jsonb)','EXECUTE')
     or has_function_privilege('authenticated','private.apply_relative(text,jsonb)','EXECUTE') then
    raise exception 'Unsafe grant';
  end if;
end
$grants$;
rollback;
