-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000801','villages-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000802','villages-editor@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000803','villages-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000804','villages-stranger@example.invalid', now());
insert into public.family_memberships(user_id, role) values
  ('00000000-0000-4000-8000-000000000801','admin'), ('00000000-0000-4000-8000-000000000802','editor'),
  ('00000000-0000-4000-8000-000000000803','viewer');
insert into public.people(id, display_name) values ('synthetic-gone','Synthetic Gone'), ('synthetic-alive','Synthetic Alive');
insert into public.village_maps(id, title, now_path, width, height, marks, credit) values
  ('synthetic', 'Synthetic', 'maps/synthetic-now.webp', 2, 1, '{synthetic-open,NULL,synthetic-closed}', 'Synthetic');
insert into public.villages(name, places, map_id) values ('Synthetic', '{"Synthetic, Village"}', 'synthetic');
insert into public.village_points(id, village, title, kind, precision_kind, proof, closed) values
  ('synthetic-open', 'Synthetic', 'Open', 'house', 'unknown', 'document', false),
  ('synthetic-closed', 'Synthetic', 'Closed', 'house', 'unknown', 'family', true);
insert into public.village_people(point_id, person_id, certainty, closed) values
  ('synthetic-open', 'synthetic-gone', 'proven', false), ('synthetic-open', 'synthetic-alive', 'proven', true),
  ('synthetic-closed', 'synthetic-alive', 'proven', true);

do $shape$
declare
  bad text;
begin
  foreach bad in array array[
    -- A point is never half known, and never on a map by guess.
    $$village_points(id, village, title, kind, precision_kind, proof, latitude) values ('a', 'Synthetic', 'a', 'a', 'near', 'document', 1)$$,
    $$village_points(id, village, title, kind, precision_kind, proof) values ('a', 'Synthetic', 'a', 'a', 'exact', 'document')$$,
    $$village_points(id, village, title, kind, precision_kind, proof, latitude, longitude) values ('a', 'Synthetic', 'a', 'a', 'unknown', 'document', 1, 1)$$,
    $$village_points(id, village, title, kind, precision_kind, proof) values ('a', 'Synthetic', 'a', 'a', 'unknown', 'rumour')$$,
    $$village_maps(id, title, now_path, width, height, credit) values ('a', 'a', 'photos/a.webp', 1, 1, 'a')$$,
    $$village_people(point_id, person_id, certainty) values ('synthetic-closed', 'synthetic-gone', 'maybe')$$
  ] loop
    begin
      execute 'insert into public.' || bad;
      raise exception using errcode = 'XX001', message = 'Kept a broken row: ' || bad;
    exception when check_violation then null;
    end;
  end loop;
end
$shape$;

set local role anon;
do $anon$
declare
  name text;
begin
  foreach name in array array['village_maps','villages','village_points','village_people'] loop
    begin
      execute format('select 1 from public.%I', name);
      raise exception using errcode = 'XX001', message = 'A guest can read ' || name;
    exception when insufficient_privilege then null;
    end;
  end loop;
end
$anon$;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000804',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000804","role":"authenticated"}',true);
do $stranger$
begin
  if exists (select 1 from public.village_maps) or exists (select 1 from public.villages)
    or exists (select 1 from public.village_points) or exists (select 1 from public.village_people) then
    raise exception 'A stranger sees villages';
  end if;
end
$stranger$;

do $members$
declare
  who record;
  act text;
begin
  for who in select * from (values
    ('00000000-0000-4000-8000-000000000801', 2, 3), ('00000000-0000-4000-8000-000000000802', 1, 1),
    ('00000000-0000-4000-8000-000000000803', 1, 1)) as v(id, points, people) loop
    perform set_config('request.jwt.claim.sub', who.id, true);
    perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', who.id), true);
    if (select count(*) from public.villages where name = 'Synthetic') <> 1
      or (select count(*) from public.village_maps where id = 'synthetic') <> 1 then
      raise exception 'A member cannot read';
    end if;
    if (select count(*) from public.village_points where village = 'Synthetic') <> who.points
      or (select count(*) from public.village_people where point_id like 'synthetic-%') <> who.people then
      raise exception 'What is closed is not read as it should be by %', who.id;
    end if;
    foreach act in array array[
      $$insert into public.villages(name) values ('a')$$, $$update public.village_points set closed = false$$,
      $$update public.village_people set closed = false$$, $$delete from public.village_maps$$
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
rollback;
