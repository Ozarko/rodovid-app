-- Synthetic rows only. Everything is rolled back.
begin;
insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000a01','home-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000a02','home-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000a03','home-editor@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000a04','home-stranger@example.invalid', now());
insert into public.people(id, display_name) values
  ('synthetic_late','Synthetic Late'), ('synthetic_alive','Synthetic Alive'), ('synthetic_other','Synthetic Other');
insert into public.events(person_id, kind, date_text, place) values
  ('synthetic_late','DEAT','1999','Синтетичне, Україна'), ('synthetic_alive','BIRT','2000',null), ('synthetic_other','BIRT','2001',null);
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000a01','admin',null),
  ('00000000-0000-4000-8000-000000000a02','viewer','synthetic_other'),
  ('00000000-0000-4000-8000-000000000a03','editor','synthetic_alive');
insert into public.person_addresses(id, person_id, address, to_date) values
  ('00000000-0000-4000-8000-000000000a11','synthetic_alive','Україна, с. Вигадане, вул. Таємна, 5', null),
  ('00000000-0000-4000-8000-000000000a12','synthetic_alive','с. Вигадане, вул. Таємна, 7', '2015'),
  ('00000000-0000-4000-8000-000000000a13','synthetic_late','с. Вигадане, вул. Таємна, 9', null),
  ('00000000-0000-4000-8000-000000000a14','synthetic_alive','Україна, с. Вигадане', null),
  ('00000000-0000-4000-8000-000000000a15','synthetic_alive','с. Вигадане, вул. Таємна, 11', null);
insert into public.hidden_records(record_kind, record_id) values ('address','00000000-0000-4000-8000-000000000a15');
insert into public.family_change_requests(kind, person_id, requested_by, proposed_changes) values
  ('edit','synthetic_alive','00000000-0000-4000-8000-000000000a03','{"evidence":"x","addresses":[{"id":null,"to":{"address":"Таємна 5"}}]}'),
  ('edit','synthetic_late','00000000-0000-4000-8000-000000000a03','{"evidence":"x","addresses":[{"id":null,"to":{"address":"Таємна 9"}}]}');

do $words$
declare v_from text; v_to text;
begin
  for v_from, v_to in values
    ('Україна, с. Вигадане, вул. Таємна, 5','Україна, с. Вигадане'), ('вул. Таємна 5, Синтетичне','Синтетичне'),
    ('Синтетичне, Таємна, 5','Синтетичне'), ('с. Вигадане вул. Таємна 5','с. Вигадане'), ('с. Вигадане Таємна',null),
    ('Україна, 00000, Івано-Вигаданська область, смт Вигадане, Таємна','Україна, Івано-Вигаданська область, смт Вигадане'),
    ('Таємна 5',null), ('12 Secret Street, Україна','Україна'), ('с.Вигадане 5','с.Вигадане'), ('м. Вигадане, площа Таємна','м. Вигадане')
  loop
    if private.short_address(v_from) is distinct from v_to then
      raise exception 'Shortened wrongly: % -> %', v_from, private.short_address(v_from);
    end if;
  end loop;
end $words$;

set local role authenticated;
do $people$
declare v_told text;
begin
  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000a02',true);
  if (select count(*) from public.person_addresses where person_id like 'synthetic%') <> 2 then raise exception 'A relative read an address of the living directly'; end if;
  select string_agg(h.address || h.short, '|' order by h.id) into v_told from public.person_homes('synthetic_alive') h;
  if v_told <> 'Україна, с. Вигадане …true|с. Вигадане, вул. Таємна, 7false|Україна, с. Вигаданеfalse' then raise exception 'A relative reads: %', v_told; end if;
  if (select string_agg(h.address, '|') from public.person_homes('synthetic_late') h) <> 'с. Вигадане, вул. Таємна, 9' then raise exception 'A home of the departed is cut'; end if;
  if (select count(*) from public.family_pending_changes() where person_id like 'synthetic%') <> 1 then raise exception 'A waiting address of the living is seen'; end if;
  begin perform private.short_address('x'); raise exception 'reached'; exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000a03',true);
  if exists (select 1 from public.person_homes('synthetic_alive') h where h.short) then raise exception 'A home of one''s own is cut'; end if;
  if (select count(*) from public.family_pending_changes() where person_id like 'synthetic%') <> 2 then raise exception 'An author does not see a proposal'; end if;

  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000a01',true);
  if (select count(*) from public.person_addresses where person_id like 'synthetic%') <> 5 or exists (select 1 from public.person_homes('synthetic_alive') h where h.short)
    or (select count(*) from public.family_pending_changes() where person_id like 'synthetic%') <> 2 then raise exception 'An administrator does not see everything'; end if;

  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000a04',true);
  if exists (select 1 from public.person_addresses) or exists (select 1 from public.person_homes('synthetic_late'))
    or exists (select 1 from public.family_pending_changes() where person_id like 'synthetic%') then raise exception 'A stranger sees homes'; end if;
end $people$;
reset role;
set local role anon;
do $anon$ begin
  begin perform public.person_homes('synthetic_late'); raise exception 'reached'; exception when insufficient_privilege then null; end;
end $anon$;
reset role;
rollback;
