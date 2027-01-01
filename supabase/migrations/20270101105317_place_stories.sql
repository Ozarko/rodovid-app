-- What went on in a village or its land, kept by place and year, so one story serves every event there and then.
-- It is background from public sources, not a fact about the family. Only trusted tooling writes to it.

create table public.place_stories (
  id bigint generated always as identity primary key,
  -- The places as the events write them.
  places text[] not null check (cardinality(places) > 0 and array_position(places, null) is null),
  from_year smallint not null,
  to_year smallint not null,
  -- How near to the place the story is.
  scope text not null check (scope in ('village','district','region')),
  story text not null check (char_length(btrim(story)) between 1 and 1000),
  source_name text not null check (char_length(btrim(source_name)) between 1 and 300),
  source_url text not null check (source_url ~ '^https?://[^[:space:]]+$'),
  check (from_year between 1000 and to_year and to_year <= 2100),
  unique (from_year, story)
);
create index place_stories_places_idx on public.place_stories using gin (places);

alter table public.place_stories enable row level security;
revoke all on public.place_stories from public, anon, authenticated;
grant select on public.place_stories to authenticated;
create policy family_read on public.place_stories for select to authenticated using ((select private.can_read_family()));
