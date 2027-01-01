-- Where the family lived: the villages, their maps, and every place there that the records or relatives name.
-- Only trusted tooling writes to these tables. What may belong to somebody alive is closed, and only administrators read it.

create table public.village_maps (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  -- The same land long ago and now, drawn to one frame. Not every map has an old one.
  old_title text check (char_length(btrim(old_title)) between 1 and 100),
  old_path text check (old_path ~ '^maps/[a-z0-9-]+\.webp$'),
  now_path text not null check (now_path ~ '^maps/[a-z0-9-]+\.webp$'),
  width smallint not null check (width > 0),
  height smallint not null check (height > 0),
  -- The points that the numbers on the picture stand for, in their order. A number of another map leaves a gap.
  marks text[] not null default '{}',
  credit text not null check (char_length(btrim(credit)) between 1 and 1000),
  -- The place of a map of the whole land among the others. A map of one village has none.
  overview smallint unique,
  check ((old_path is null) = (old_title is null))
);

create table public.villages (
  name text primary key check (char_length(btrim(name)) between 1 and 100),
  -- The places as the events write them.
  places text[] not null default '{}' check (array_position(places, null) is null),
  title text check (char_length(btrim(title)) between 1 and 200),
  map_id text references public.village_maps(id) on delete set null
);
create index villages_map_idx on public.villages(map_id);

create table public.village_points (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  village text not null references public.villages(name) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  kind text not null check (char_length(btrim(kind)) between 1 and 60),
  -- The number of a house. Numbers changed over time, so a house without a point never gets one by guess.
  house smallint check (house > 0),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  precision_kind text not null check (precision_kind in ('exact','near','told','unknown')),
  radius_m integer check (radius_m > 0),
  years text not null default '',
  about text not null default '' check (char_length(about) <= 2000),
  source text not null default '' check (char_length(source) <= 2000),
  proof text not null check (proof in ('document','old_map','family','conclusion','article')),
  links text[] not null default '{}' check (array_position(links, null) is null),
  note text not null default '' check (char_length(note) <= 4000),
  closed boolean not null default false,
  check ((latitude is null) = (longitude is null)),
  check ((latitude is null) = (precision_kind = 'unknown'))
);
create index village_points_village_idx on public.village_points(village);

create table public.village_people (
  point_id text not null references public.village_points(id) on delete cascade,
  person_id text not null references public.people(id) on delete cascade,
  years text not null default '',
  doings text[] not null default '{}' check (array_position(doings, null) is null),
  certainty text not null check (certainty in ('proven','likely','family')),
  closed boolean not null default false,
  primary key (point_id, person_id)
);
create index village_people_person_idx on public.village_people(person_id);

alter table public.village_maps enable row level security;
alter table public.villages enable row level security;
alter table public.village_points enable row level security;
alter table public.village_people enable row level security;
revoke all on public.village_maps, public.villages, public.village_points, public.village_people from public, anon, authenticated;
grant select on public.village_maps, public.villages, public.village_points, public.village_people to authenticated;

create policy family_read on public.village_maps for select to authenticated using ((select private.can_read_family()));
create policy family_read on public.villages for select to authenticated using ((select private.can_read_family()));
create policy family_read on public.village_points for select to authenticated
  using ((select private.can_read_family()) and (not closed or (select private.can_admin_family())));
create policy family_read on public.village_people for select to authenticated
  using ((select private.can_read_family()) and (not closed or (select private.can_admin_family())));
