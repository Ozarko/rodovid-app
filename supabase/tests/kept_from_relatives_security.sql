-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000901','kept-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000902','kept-editor@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000903','kept-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000904','kept-stranger@example.invalid', now());
insert into public.family_memberships(user_id, role) values
  ('00000000-0000-4000-8000-000000000901','admin'), ('00000000-0000-4000-8000-000000000902','editor'),
  ('00000000-0000-4000-8000-000000000903','viewer');
insert into public.people(id, display_name) values ('kept_shown','Synthetic Shown'), ('kept_away','Synthetic Away');
insert into public.families(id) values ('kept_family');
insert into public.family_members(family_id, person_id, role, position) values
  ('kept_family','kept_shown','wife',0), ('kept_family','kept_away','child',0);
insert into public.events(id, person_id, family_id, kind, date_text) values
  ('kept_shown_birth','kept_shown',null,'BIRT','1800'), ('kept_shown_death','kept_shown',null,'DEAT','1860'),
  ('kept_away_birth','kept_away',null,'BIRT','1825'), ('kept_away_death','kept_away',null,'DEAT','1870'),
  ('kept_wedding',null,'kept_family','MARR','1820');
insert into public.citations(id, person_id, event_id, source_text) values
  ('kept_c_shown',null,'kept_shown_birth','Synthetic'), ('kept_c_away','kept_away',null,'Synthetic'),
  ('kept_c_away_birth',null,'kept_away_birth','Synthetic');
insert into public.readings(id, languages, original, translation) values ('kept_reading','{la}','Synthetic','Synthetic');
insert into public.citation_readings(citation_id, reading_id, fits) values
  ('kept_c_shown','kept_reading','yes'), ('kept_c_away_birth','kept_reading','yes');
insert into public.genealogy_imports(id, source_name, sha256) values
  ('00000000-0000-4000-8000-0000000009aa','synthetic.ged', repeat('9', 64));
insert into public.gedcom_records(import_id, ordinal, tag, raw_text) values
  ('00000000-0000-4000-8000-0000000009aa', 0, 'HEAD', '0 HEAD');
insert into public.hidden_records(record_kind, record_id, hidden_by) values
  ('person','kept_away','00000000-0000-4000-8000-000000000901');

-- What one person sees of all that, in one line.
create function pg_temp.seen() returns text language sql as $$
  select concat_ws(' ',
    (select count(*) from public.people where id like 'kept%'),
    (select count(*) from public.family_members where family_id = 'kept_family'),
    (select count(*) from public.events where id like 'kept%'),
    (select count(*) from public.citations where id like 'kept%'),
    (select count(*) from public.citation_readings where reading_id = 'kept_reading'),
    (select count(*) from public.gedcom_records where import_id = '00000000-0000-4000-8000-0000000009aa'))
$$;
grant execute on function pg_temp.seen() to authenticated;

set local role authenticated;
do $seen$
declare
  who record;
begin
  for who in select * from (values
    ('901','admin','2 2 5 3 2 1'), ('902','editor','1 1 3 1 1 0'),
    ('903','viewer','1 1 3 1 1 0'), ('904','stranger','0 0 0 0 0 0')) as w(id, title, sees)
  loop
    perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000' || who.id, true);
    perform set_config('request.jwt.claims', json_build_object('sub','00000000-0000-4000-8000-000000000' || who.id,'role','authenticated')::text, true);
    if pg_temp.seen() <> who.sees then
      raise exception 'The % sees %, not %', who.title, pg_temp.seen(), who.sees;
    end if;
  end loop;
end
$seen$;

-- A viewer still proposes an edit of whoever is shown, and not of whoever is put away.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000903',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000903","role":"authenticated"}',true);
do $proposal$
declare
  v_edit constant jsonb := '{"evidence":"Synthetic","person":{"display_name":{"was":"Synthetic Shown","to":"Synthetic Shown B"}}}';
  v_id uuid := public.submit_family_change_request('edit','kept_shown',v_edit);
begin
  if not exists (select 1 from public.family_change_requests where id = v_id and status = 'pending') then
    raise exception 'A viewer cannot propose';
  end if;
  begin
    perform public.submit_family_change_request('edit','kept_away',v_edit);
    raise exception using errcode = 'XX001', message = 'A proposal about a person who is put away';
  exception when invalid_parameter_value then null;
  end;
end
$proposal$;

-- Brought back, the person is seen by everybody again.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000901',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000901","role":"authenticated"}',true);
select public.restore_hidden_record('person','kept_away');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000903',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000903","role":"authenticated"}',true);
do $back$
begin
  if pg_temp.seen() <> '2 2 5 3 2 0' then raise exception 'Not brought back whole: %', pg_temp.seen(); end if;
end
$back$;

reset role;
set local role anon;
do $anon$
declare
  name text;
begin
  foreach name in array array['people','family_members','events','citations','citation_readings','gedcom_records'] loop
    begin
      execute format('select 1 from public.%I', name);
      raise exception using errcode = 'XX001', message = 'A guest can read ' || name;
    exception when insufficient_privilege then null;
    end;
  end loop;
end
$anon$;

reset role;
rollback;
