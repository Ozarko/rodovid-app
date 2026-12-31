-- What a record says, word for word and in Ukrainian, beside the citations that point at it.
-- Members of the family read these tables. Only trusted import tooling writes to them.

create table public.readings (
  id text primary key,
  languages text[] not null check (languages <@ array['la','uk','pl','en','de','ru'] and cardinality(languages) > 0),
  original text not null check (btrim(original) <> ''),
  translation text not null check (btrim(translation) <> ''),
  -- What other records tell differently, in plain words.
  note text check (btrim(note) <> '')
);

-- Who stood by and what else the record names, as it is written in the translation. A name here is no proof of kin.
create table public.reading_details (
  reading_id text not null references public.readings(id) on delete cascade,
  kind text not null check (kind in ('godparents','witnesses','midwife','priest','work','house','cause')),
  words text not null check (btrim(words) <> ''),
  primary key (reading_id, kind, words)
);
create index reading_details_words_idx on public.reading_details(kind, words);

create table public.citation_readings (
  citation_id text not null references public.citations(id) on delete cascade,
  reading_id text not null references public.readings(id) on delete cascade,
  -- How far the record bears the citation out. 'no' means that it speaks of something else.
  fits text not null check (fits in ('yes','partly','unsure','no')),
  primary key (citation_id, reading_id)
);
create index citation_readings_reading_idx on public.citation_readings(reading_id);

-- Records about people who may be alive are not kept, whoever brings them.
create function private.guard_reading() returns trigger
language plpgsql security definer set search_path = ''
as $fn$
begin
  if exists (
    select 1
    from public.citations c
    left join public.events e on e.id = c.event_id
    left join public.family_members f on f.family_id = coalesce(c.family_id, e.family_id) and f.role <> 'child'
    cross join lateral (values (c.person_id), (e.person_id), (f.person_id)) as who(id)
    where c.id = new.citation_id and who.id is not null and not private.has_passed(who.id)
  ) then
    raise exception 'Records of the living are not kept' using errcode = '22023';
  end if;
  return new;
end
$fn$;
revoke all on function private.guard_reading() from public, anon, authenticated;
create trigger guard_reading before insert or update on public.citation_readings
  for each row execute function private.guard_reading();

do $policies$
declare
  t text;
begin
  foreach t in array array['readings','reading_details','citation_readings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format(
      'create policy family_read on public.%I for select to authenticated using ((select private.can_read_family()))', t);
  end loop;
end
$policies$;
