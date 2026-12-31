-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000601','readings-editor@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000602','readings-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000603','readings-stranger@example.invalid', now());
insert into public.people(id, display_name, sex) values
  ('synthetic_late','Synthetic Late','M'), ('synthetic_alive','Synthetic Alive','F');
insert into public.families(id) values ('synthetic_pair');
insert into public.family_members(family_id, person_id, role, position) values
  ('synthetic_pair','synthetic_late','husband',0), ('synthetic_pair','synthetic_alive','wife',1);
insert into public.events(id, person_id, family_id, kind, date_text) values
  ('synthetic_birth','synthetic_late',null,'BIRT','1850'),
  ('synthetic_youth','synthetic_alive',null,'BIRT','2000'),
  ('synthetic_wedding',null,'synthetic_pair','MARR','2020');
insert into public.citations(id, person_id, event_id, source_text) values
  ('synthetic_c1',null,'synthetic_birth','1'), ('synthetic_c2',null,'synthetic_youth','2'),
  ('synthetic_c3',null,'synthetic_wedding','3'), ('synthetic_c4','synthetic_alive',null,'4');
insert into public.family_memberships(user_id, role) values
  ('00000000-0000-4000-8000-000000000601','editor'), ('00000000-0000-4000-8000-000000000602','viewer');
insert into public.readings(id, languages, original, translation) values ('synthetic_r','{la}','Synthetica','Synthetic');
insert into public.reading_details values ('synthetic_r','midwife','Synthetic Midwife'), ('synthetic_r','house','1');
insert into public.citation_readings values ('synthetic_c1','synthetic_r','yes');

do $living$
declare
  c text;
begin
  foreach c in array array['synthetic_c2','synthetic_c3','synthetic_c4'] loop
    begin
      insert into public.citation_readings values (c,'synthetic_r','yes');
      raise exception using errcode = 'XX001', message = 'Kept a record of the living: ' || c;
    exception when invalid_parameter_value then null;
    end;
  end loop;
end
$living$;

set local role anon;
do $anon$
declare
  t text;
begin
  foreach t in array array['readings','reading_details','citation_readings'] loop
    begin
      execute format('select 1 from public.%I', t);
      raise exception using errcode = 'XX001', message = 'A guest can read ' || t;
    exception when insufficient_privilege then null;
    end;
  end loop;
end
$anon$;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000603',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000603","role":"authenticated"}',true);
do $stranger$
begin
  if exists (select 1 from public.readings) or exists (select 1 from public.reading_details) or exists (select 1 from public.citation_readings) then
    raise exception 'A stranger sees readings';
  end if;
end
$stranger$;

do $members$
declare
  who text;
  act text;
begin
  foreach who in array array['00000000-0000-4000-8000-000000000601','00000000-0000-4000-8000-000000000602'] loop
    perform set_config('request.jwt.claim.sub', who, true);
    perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', who), true);
    if (select count(*) from public.citation_readings l join public.readings r on r.id = l.reading_id
        join public.reading_details d on d.reading_id = r.id where l.citation_id = 'synthetic_c1') <> 2 then
      raise exception 'A member cannot read';
    end if;
    foreach act in array array[
      $$insert into public.readings(id, languages, original, translation) values ('x','{la}','x','x')$$,
      $$update public.readings set translation = 'x'$$, $$delete from public.readings$$,
      $$insert into public.reading_details values ('synthetic_r','cause','x')$$,
      $$update public.reading_details set words = 'x'$$, $$delete from public.reading_details$$,
      $$insert into public.citation_readings values ('synthetic_c1','synthetic_r','no')$$,
      $$update public.citation_readings set fits = 'no'$$, $$delete from public.citation_readings$$
    ] loop
      begin
        execute act;
        raise exception using errcode = 'XX001', message = 'A member can write: ' || act;
      exception when insufficient_privilege then null;
      end;
    end loop;
  end loop;
end
$members$;

reset role;
do $grants$
begin
  if has_function_privilege('authenticated','private.guard_reading()','EXECUTE')
     or has_function_privilege('anon','private.guard_reading()','EXECUTE') then
    raise exception 'Unsafe grant';
  end if;
end
$grants$;
rollback;
