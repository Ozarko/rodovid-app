-- Synthetic rows only. Everything is rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000701','stories-editor@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000702','stories-viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000703','stories-stranger@example.invalid', now());
insert into public.family_memberships(user_id, role) values
  ('00000000-0000-4000-8000-000000000701','editor'), ('00000000-0000-4000-8000-000000000702','viewer');
insert into public.place_stories(places, from_year, to_year, scope, story, source_name, source_url) values
  ('{"Synthetic, Village","Synthetic"}', 1850, 1851, 'village', 'Synthetic story', 'Synthetic source', 'https://example.invalid/a');

do $shape$
declare
  bad text;
begin
  foreach bad in array array[
    $$('{}', 1850, 1850, 'village', 'a', 'a', 'https://example.invalid')$$,
    $$('{a}', 1851, 1850, 'village', 'a', 'a', 'https://example.invalid')$$,
    $$('{a}', 1850, 1850, 'planet', 'a', 'a', 'https://example.invalid')$$,
    $$('{a}', 1850, 1850, 'village', ' ', 'a', 'https://example.invalid')$$,
    $$('{a}', 1850, 1850, 'village', 'a', 'a', 'javascript:alert(1)')$$
  ] loop
    begin
      execute 'insert into public.place_stories(places, from_year, to_year, scope, story, source_name, source_url) values ' || bad;
      raise exception using errcode = 'XX001', message = 'Kept a broken story: ' || bad;
    exception when check_violation then null;
    end;
  end loop;
end
$shape$;

set local role anon;
do $anon$
begin
  perform 1 from public.place_stories;
  raise exception using errcode = 'XX001', message = 'A guest can read stories';
exception when insufficient_privilege then null;
end
$anon$;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000703',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000703","role":"authenticated"}',true);
do $stranger$
begin
  if exists (select 1 from public.place_stories) then
    raise exception 'A stranger sees stories';
  end if;
end
$stranger$;

do $members$
declare
  who text;
  act text;
begin
  foreach who in array array['00000000-0000-4000-8000-000000000701','00000000-0000-4000-8000-000000000702'] loop
    perform set_config('request.jwt.claim.sub', who, true);
    perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', who), true);
    if (select count(*) from public.place_stories where places && array['Synthetic']) <> 1 then
      raise exception 'A member cannot read';
    end if;
    foreach act in array array[
      $$insert into public.place_stories(places, from_year, to_year, scope, story, source_name, source_url) values ('{a}', 1, 1, 'village', 'a', 'a', 'https://example.invalid')$$,
      $$update public.place_stories set story = 'x'$$, $$delete from public.place_stories$$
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
