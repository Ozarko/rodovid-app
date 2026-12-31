-- Members propose changes and nothing in the archive moves until an administrator approves them.
-- Every proposal is one row of family_change_requests: who, when, what was, what it should be, how it is known.
-- An approved proposal is applied in one transaction, or not at all.
--   edit      the name, the notes, the events and the addresses of one person
--   relative  a new person together with the tie to someone already in the tree
--   photo     one photograph with its description, time, events and people, or taking it away
--   portrait  the face shown for a person in the tree
--   removal   a person who should no longer be shown
-- The tables of the GEDCOM import keep their columns: apply_research_update compares whole rows.

/* ---------- what the import does not know ---------- */

-- One picture is one row with an id of its own, no matter how many people and events it is tied to.
-- Nobody can use a picture without a description, a time and an event, so none is kept that way.
-- media_references stays as the import left it, and the pictures of the import are told anew by the family.
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  path text not null unique check (char_length(path) between 1 and 500),
  -- A document is shown as a page and never stands in for a face.
  kind text not null default 'photo' check (kind in ('photo','document')),
  -- The hash of the original file. Evidence of later research finds its scan by it, whatever the file is called.
  original_sha256 text unique check (original_sha256 ~ '^[0-9a-f]{64}$'),
  -- Grows with every approved change, so nobody overwrites what they have not seen.
  revision integer not null default 0,
  description text not null check (char_length(btrim(description)) between 1 and 2000),
  -- A GEDCOM date, kept in its own words and never made more exact than it is.
  date_text text not null check (char_length(btrim(date_text)) between 1 and 100)
);

-- Someone on a picture: a person of the tree, or only a name when they are not in it, such as a neighbour.
create table public.photo_people (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  person_id text references public.people(id) on delete restrict,
  name text check (char_length(btrim(name)) between 1 and 300),
  -- The middle of the face, measured from the upper left corner. Unknown for people who are only named.
  x real check (x between 0 and 1),
  y real check (y between 0 and 1),
  unique (photo_id, person_id),
  check (num_nonnulls(person_id, name) = 1),
  check (num_nonnulls(x, y) <> 1)
);
create index photo_people_person_idx on public.photo_people(person_id);

-- A picture may belong to several events: one page of a parish book often proves more than one.
create table public.photo_events (
  photo_id uuid not null references public.photos(id) on delete cascade,
  event_id text not null references public.events(id) on delete cascade,
  primary key (photo_id, event_id)
);
create index photo_events_event_idx on public.photo_events(event_id);

-- What the import has no column for. The kinds of events are a closed list, and 'EVEN' says its own name here.
create table public.event_details (
  event_id text primary key references public.events(id) on delete cascade,
  title text check (char_length(btrim(title)) between 1 and 100),
  -- What went on around at that time, told by the family itself.
  region text check (char_length(btrim(region)) between 1 and 2000),
  check (num_nonnulls(title, region) > 0)
);

-- Where a person lived. The years are GEDCOM dates, so doubt stays visible, and either may be unknown.
create table public.person_addresses (
  id uuid primary key default gen_random_uuid(),
  person_id text not null references public.people(id) on delete restrict,
  address text not null check (char_length(btrim(address)) between 1 and 300),
  from_date text check (char_length(from_date) between 1 and 100),
  to_date text check (char_length(to_date) between 1 and 100)
);
create index person_addresses_person_idx on public.person_addresses(person_id);

-- A portrait is a square cut out of a photograph and stored as a file of its own.
create table public.portraits (
  person_id text primary key references public.people(id) on delete restrict,
  path text not null check (char_length(path) between 1 and 500)
);
create index portraits_path_idx on public.portraits(path);

-- Nothing is destroyed. What an administrator agreed to remove is no longer shown and can be brought back.
create table public.hidden_records (
  record_kind text not null check (record_kind in ('person','event','photo','address')),
  record_id text not null check (char_length(record_id) between 1 and 500),
  hidden_at timestamptz not null default now(),
  hidden_by uuid references auth.users(id) on delete set null,
  primary key (record_kind, record_id)
);
create index hidden_records_author_idx on public.hidden_records(hidden_by);
-- A marriage belongs to a family, everything else to one person. The kinds are a closed list.
alter table public.events add constraint events_kind_owner_check check (
  case when kind = 'MARR' then family_id is not null
       else kind in ('BIRT','CHR','RESI','DEAT','BURI','EVEN') and person_id is not null end
);

do $policies$
declare
  t text;
begin
  foreach t in array array['photos','photo_people','photo_events','event_details','person_addresses','portraits','hidden_records'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format(
      'create policy family_read on public.%I for select to authenticated using ((select private.can_read_family()))', t);
  end loop;
end
$policies$;

/* ---------- small helpers ---------- */

create function private.require_evidence(p_changes jsonb) returns void
language plpgsql immutable set search_path = ''
as $fn$
begin
  if jsonb_typeof(p_changes -> 'evidence') is distinct from 'string'
     or char_length(btrim(p_changes ->> 'evidence')) not between 1 and 2000 then
    raise exception 'A proposal must say how it is known' using errcode = '22023';
  end if;
end
$fn$;

create function private.only_keys(p_object jsonb, p_known text[]) returns void
language plpgsql immutable set search_path = ''
as $fn$
begin
  if jsonb_typeof(p_object) is distinct from 'object'
     or exists (select 1 from jsonb_object_keys(p_object) k where k <> all (p_known)) then
    raise exception 'Unknown part of a proposal' using errcode = '22023';
  end if;
end
$fn$;

create function private.is_hidden(p_kind text, p_id text) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.hidden_records h where h.record_kind = p_kind and h.record_id = p_id) $$;

-- A file that a member has just put into their own folder and that is not used anywhere yet.
create function private.is_fresh_upload(p_path text, p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(p_path, '') ~ ('^proposals/' || p_user::text || '/[0-9a-f-]{36}/full\.(webp|jpg)$')
    and exists (select 1 from storage.objects o where o.bucket_id = 'family-archive' and o.name = p_path)
    and not exists (select 1 from public.photos f where f.path = p_path)
    and not exists (select 1 from public.portraits f where f.path = p_path)
$$;

/* ---------- edit ---------- */

create function private.check_family_edit(p_person_id text, p_user uuid, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_item jsonb;
  v_kind text;
  k text;
begin
  if p_user is null or p_person_id is null or not exists (select 1 from public.people p where p.id = p_person_id) then
    raise exception 'An edit needs a person and an author' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p_changes) loop
    if k not in ('evidence','person','events','addresses') then
      raise exception 'Unknown part of an edit' using errcode = '22023';
    end if;
  end loop;
  if jsonb_typeof(p_changes -> 'evidence') is distinct from 'string'
     or char_length(btrim(p_changes ->> 'evidence')) not between 1 and 2000 then
    raise exception 'An edit must say how it is known' using errcode = '22023';
  end if;
  if not (p_changes ?| array['person','events','addresses'])
     or jsonb_typeof(coalesce(p_changes -> 'person', '{}')) <> 'object'
     or jsonb_typeof(coalesce(p_changes -> 'events', '[]')) <> 'array'
     or jsonb_typeof(coalesce(p_changes -> 'addresses', '[]')) <> 'array' then
    raise exception 'Invalid edit' using errcode = '22023';
  end if;
  if jsonb_array_length(coalesce(p_changes -> 'events', '[]')) > 40
     or jsonb_array_length(coalesce(p_changes -> 'addresses', '[]')) > 40 then
    raise exception 'Too many changes in one edit' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(coalesce(p_changes -> 'person', '{}')) loop
    if k not in ('display_name','notes') then
      raise exception 'This field cannot be edited' using errcode = '22023';
    end if;
  end loop;
  if (p_changes -> 'person') ? 'display_name'
     and char_length(btrim(coalesce(p_changes #>> '{person,display_name,to}', ''))) not between 1 and 300 then
    raise exception 'A person needs a name' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(coalesce(p_changes -> 'events', '[]')) loop
    if jsonb_typeof(v_item) <> 'object'
       or (jsonb_typeof(v_item -> 'to') is distinct from 'object')
          = (v_item -> 'remove' is distinct from 'true'::jsonb)
       or (v_item ? 'remove' and v_item ->> 'id' is null) then
      raise exception 'Invalid event' using errcode = '22023';
    end if;
    if v_item ->> 'id' is not null then
      -- Only events of this person, or of a family this person founded.
      if private.is_hidden('event', v_item ->> 'id') or not exists (
        select 1 from public.events e where e.id = v_item ->> 'id' and (
          e.person_id = p_person_id or e.family_id in (
            select m.family_id from public.family_members m
            where m.person_id = p_person_id and m.role in ('husband','wife')
          )
        )
      ) then
        raise exception 'This event belongs to someone else' using errcode = '42501';
      end if;
    elsif v_item ->> 'kind' = 'MARR' then
      if not exists (
        select 1 from public.family_members m
        where m.family_id = v_item ->> 'family_id' and m.person_id = p_person_id and m.role in ('husband','wife')
      ) then
        raise exception 'This family belongs to someone else' using errcode = '42501';
      end if;
    elsif coalesce(v_item ->> 'kind', '') not in ('BIRT','CHR','RESI','DEAT','BURI','EVEN') then
      raise exception 'Unknown kind of event' using errcode = '22023';
    end if;
    -- Only an event of no other kind has a name of its own, and it has to have one.
    v_kind := coalesce((select e.kind from public.events e where e.id = v_item ->> 'id'), v_item ->> 'kind');
    if v_item ? 'to' and (case when v_kind = 'EVEN'
         then char_length(btrim(coalesce(v_item #>> '{to,title}', ''))) not between 1 and 100
         else v_item #>> '{to,title}' is not null end) then
      raise exception 'Invalid name of an event' using errcode = '22023';
    end if;
    if char_length(btrim(v_item #>> '{to,region}')) > 2000 then
      raise exception 'Too long' using errcode = '22023';
    end if;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_changes -> 'addresses', '[]')) loop
    perform private.only_keys(v_item, array['id','was','to','remove']);
    if (v_item -> 'to' is not null) = (v_item -> 'remove' is not null)
       or (v_item ? 'remove' and (v_item -> 'remove' <> 'true'::jsonb or v_item ->> 'id' is null)) then
      raise exception 'Invalid address' using errcode = '22023';
    end if;
    if v_item ->> 'id' is not null and (private.is_hidden('address', v_item ->> 'id') or not exists (
      select 1 from public.person_addresses a where a.id::text = v_item ->> 'id' and a.person_id = p_person_id)) then
      raise exception 'This address belongs to someone else' using errcode = '42501';
    end if;
    if v_item ? 'to' then
      perform private.only_keys(v_item -> 'to', array['address','from_date','to_date']);
      if char_length(btrim(coalesce(v_item #>> '{to,address}', ''))) not between 1 and 300
         or char_length(v_item #>> '{to,from_date}') > 100 or char_length(v_item #>> '{to,to_date}') > 100 then
        raise exception 'Invalid address' using errcode = '22023';
      end if;
    end if;
  end loop;
end
$fn$;
revoke all on function private.check_family_edit(text, uuid, jsonb) from public, anon, authenticated;

create function private.tell_event(p_event text, p_title text, p_region text) returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  if num_nonnulls(p_title, p_region) = 0 then
    delete from public.event_details d where d.event_id = p_event;
  else
    insert into public.event_details(event_id, title, region) values (p_event, p_title, p_region)
    on conflict (event_id) do update set title = excluded.title, region = excluded.region;
  end if;
end
$fn$;
revoke all on function private.tell_event(text, text, text) from public, anon, authenticated;

create function private.apply_family_edit(p_person_id text, p_user uuid, p_changes jsonb) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_person public.people%rowtype;
  v_event public.events%rowtype;
  v_item jsonb;
  v_date text;
  v_place text;
  v_notes text;
  v_title text;
  v_region text;
  v_id text;
  v_address public.person_addresses%rowtype;
begin
  perform private.check_family_edit(p_person_id, p_user, p_changes);
  select * into v_person from public.people p where p.id = p_person_id for update;

  -- The record must still be what the author saw. Otherwise a newer change would be lost.
  if ((p_changes -> 'person') ? 'display_name'
      and v_person.display_name is distinct from p_changes #>> '{person,display_name,was}')
     or ((p_changes -> 'person') ? 'notes' and v_person.notes is distinct from p_changes #>> '{person,notes,was}') then
    raise exception 'The person has changed since' using errcode = '40001';
  end if;
  update public.people p set
    display_name = case when (p_changes -> 'person') ? 'display_name'
      then btrim(p_changes #>> '{person,display_name,to}') else p.display_name end,
    notes = case when (p_changes -> 'person') ? 'notes'
      then nullif(btrim(p_changes #>> '{person,notes,to}'), '') else p.notes end
  where p.id = p_person_id and p_changes ? 'person';

  for v_item in select value from jsonb_array_elements(coalesce(p_changes -> 'events', '[]')) loop
    v_date := nullif(btrim(v_item #>> '{to,date_text}'), '');
    v_place := nullif(btrim(v_item #>> '{to,place}'), '');
    v_notes := nullif(btrim(v_item #>> '{to,notes}'), '');
    v_title := nullif(btrim(v_item #>> '{to,title}'), '');
    v_region := nullif(btrim(v_item #>> '{to,region}'), '');
    if v_item ->> 'id' is null then
      insert into public.events(person_id, family_id, kind, date_text, place, notes) values (
        case when v_item ->> 'kind' <> 'MARR' then p_person_id end,
        case when v_item ->> 'kind' = 'MARR' then v_item ->> 'family_id' end,
        v_item ->> 'kind', v_date, v_place, v_notes
      ) returning id into v_id;
      perform private.tell_event(v_id, v_title, v_region);
      continue;
    end if;
    select * into v_event from public.events e where e.id = v_item ->> 'id' for update;
    if (v_event.date_text, v_event.place, v_event.notes,
        (select d.title from public.event_details d where d.event_id = v_event.id),
        (select d.region from public.event_details d where d.event_id = v_event.id))
       is distinct from (v_item #>> '{was,date_text}', v_item #>> '{was,place}', v_item #>> '{was,notes}',
        v_item #>> '{was,title}', v_item #>> '{was,region}') then
      raise exception 'The event has changed since' using errcode = '40001';
    end if;
    if v_item ? 'remove' then
      insert into public.hidden_records(record_kind, record_id, hidden_by)
      values ('event', v_event.id, (select auth.uid())) on conflict do nothing;
      continue;
    end if;
    update public.events e set date_text = v_date, place = v_place, notes = v_notes where e.id = v_event.id;
    perform private.tell_event(v_event.id, v_title, v_region);
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_changes -> 'addresses', '[]')) loop
    if v_item ->> 'id' is null then
      insert into public.person_addresses(person_id, address, from_date, to_date) values (
        p_person_id, btrim(v_item #>> '{to,address}'),
        nullif(btrim(v_item #>> '{to,from_date}'), ''), nullif(btrim(v_item #>> '{to,to_date}'), ''));
      continue;
    end if;
    select * into v_address from public.person_addresses a where a.id::text = v_item ->> 'id' for update;
    if (v_address.address, v_address.from_date, v_address.to_date)
       is distinct from (v_item #>> '{was,address}', v_item #>> '{was,from_date}', v_item #>> '{was,to_date}') then
      raise exception 'The address has changed since' using errcode = '40001';
    end if;
    if v_item ? 'remove' then
      insert into public.hidden_records(record_kind, record_id, hidden_by)
      values ('address', v_address.id::text, (select auth.uid())) on conflict do nothing;
      continue;
    end if;
    update public.person_addresses a set address = btrim(v_item #>> '{to,address}'),
      from_date = nullif(btrim(v_item #>> '{to,from_date}'), ''),
      to_date = nullif(btrim(v_item #>> '{to,to_date}'), '')
    where a.id = v_address.id;
  end loop;
end
$fn$;
revoke all on function private.apply_family_edit(text, uuid, jsonb) from public, anon, authenticated;

/* ---------- relative ---------- */

-- The family the new person joins. Null means that a new family has to be made.
create function private.family_for(p_person_id text, p_link text, p_family_id text) returns text
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_families text[];
  v_role text := case when p_link in ('spouse','child') then 'founder' else 'child' end;
begin
  select coalesce(array_agg(distinct m.family_id), '{}') into v_families
  from public.family_members m
  where m.person_id = p_person_id and (m.role = 'child') = (v_role = 'child');

  if p_family_id is not null and p_family_id <> all (v_families) then
    raise exception 'This family belongs to someone else' using errcode = '42501';
  end if;
  if p_family_id is null and v_role = 'child' then
    if cardinality(v_families) > 1 then
      raise exception 'Choose the family' using errcode = '22023';
    end if;
    p_family_id := v_families[1];
  end if;
  if p_link = 'sibling' and p_family_id is null then
    raise exception 'Parents are not known' using errcode = '22023';
  end if;
  if p_family_id is not null and (
    (p_link = 'spouse' and exists (
      select 1 from public.family_members m
      where m.family_id = p_family_id and m.role <> 'child' and m.person_id <> p_person_id))
    or (p_link in ('father','mother') and exists (
      select 1 from public.family_members m
      where m.family_id = p_family_id and m.role = case p_link when 'father' then 'husband' else 'wife' end))
  ) then
    raise exception 'This place in the family is taken' using errcode = '22023';
  end if;
  return p_family_id;
end
$fn$;

create function private.check_relative(p_person_id text, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_item jsonb;
begin
  perform private.require_evidence(p_changes);
  perform private.only_keys(p_changes, array['evidence','link','family_id','name','sex','events']);
  if coalesce(p_changes ->> 'link', '') not in ('father','mother','spouse','child','sibling')
     or char_length(btrim(coalesce(p_changes ->> 'name', ''))) not between 1 and 300
     or coalesce(p_changes ->> 'sex', 'M') not in ('M','F')
     or jsonb_typeof(coalesce(p_changes -> 'events', '[]')) <> 'array' then
    raise exception 'Invalid relative' using errcode = '22023';
  end if;
  if jsonb_array_length(coalesce(p_changes -> 'events', '[]')) > 4 then
    raise exception 'Too many events' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(coalesce(p_changes -> 'events', '[]')) loop
    perform private.only_keys(v_item, array['kind','date_text','place']);
    if coalesce(v_item ->> 'kind', '') not in ('BIRT','CHR','DEAT','BURI')
       or char_length(v_item ->> 'date_text') > 100 or char_length(v_item ->> 'place') > 300 then
      raise exception 'Invalid event' using errcode = '22023';
    end if;
  end loop;
  perform private.family_for(p_person_id, p_changes ->> 'link', p_changes ->> 'family_id');
end
$fn$;

create function private.join_family(p_family text, p_person text, p_role text) returns void
language sql security definer set search_path = ''
as $$
  insert into public.family_members(family_id, person_id, role, position)
  select p_family, p_person, p_role, coalesce(max(m.position) + 1, 0)
  from public.family_members m where m.family_id = p_family and m.role = p_role
$$;

create function private.apply_relative(p_person_id text, p_changes jsonb) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_link text := p_changes ->> 'link';
  v_family text;
  v_new text;
  v_anchor_role text;
  v_role text;
begin
  -- Two approvals for one family wait for each other, so a place in it cannot be given twice.
  lock table public.family_members in share row exclusive mode;
  perform private.check_relative(p_person_id, p_changes);
  v_family := private.family_for(p_person_id, v_link, p_changes ->> 'family_id');
  select case when p.sex = 'F' then 'wife' else 'husband' end into v_anchor_role
  from public.people p where p.id = p_person_id;
  -- Of two people whose sex nobody wrote down, one still has to take the other place.
  if v_link = 'spouse' and p_changes ->> 'sex' is not null
     and exists (select 1 from public.people p where p.id = p_person_id and p.sex is null) then
    v_anchor_role := case p_changes ->> 'sex' when 'M' then 'wife' else 'husband' end;
  end if;
  v_role := case v_link
    when 'father' then 'husband'
    when 'mother' then 'wife'
    when 'spouse' then case coalesce(p_changes ->> 'sex', '')
      when 'M' then 'husband'
      when 'F' then 'wife'
      else case v_anchor_role when 'wife' then 'husband' else 'wife' end
    end
    else 'child'
  end;

  insert into public.people(display_name, sex) values (
    btrim(p_changes ->> 'name'),
    case v_link when 'father' then 'M' when 'mother' then 'F' else p_changes ->> 'sex' end
  ) returning id into v_new;
  if v_family is null then
    insert into public.families default values returning id into v_family;
    perform private.join_family(v_family, p_person_id,
      case when v_link in ('father','mother') then 'child' else v_anchor_role end);
  end if;
  perform private.join_family(v_family, v_new, v_role);
  insert into public.events(person_id, kind, date_text, place)
  select v_new, e ->> 'kind', nullif(btrim(e ->> 'date_text'), ''), nullif(btrim(e ->> 'place'), '')
  from jsonb_array_elements(coalesce(p_changes -> 'events', '[]')) e
  where coalesce(btrim(e ->> 'date_text'), '') <> '' or coalesce(btrim(e ->> 'place'), '') <> '';
end
$fn$;

/* ---------- photo ---------- */

-- What is known of a photograph now. The author of a proposal has seen exactly this.
create function private.photo_state(p_id text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'revision', f.revision, 'kind', f.kind, 'description', f.description, 'date_text', f.date_text,
    'events', coalesce((select jsonb_agg(q.event_id order by q.event_id collate "C")
      from public.photo_events q where q.photo_id = f.id), '[]'),
    'people', coalesce((select jsonb_agg(q.person_id order by q.person_id collate "C")
      from public.photo_people q where q.photo_id = f.id and q.person_id is not null), '[]'),
    'names', coalesce((select jsonb_agg(q.name order by q.name collate "C")
      from public.photo_people q where q.photo_id = f.id and q.name is not null), '[]'))
  from public.photos f where f.id::text = p_id
$$;

create function private.check_photo(p_user uuid, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_to jsonb := p_changes -> 'to';
  v_id text := p_changes ->> 'id';
  v_known boolean := private.photo_state(p_changes ->> 'id') is not null;
begin
  perform private.only_keys(p_changes, array['evidence','id','path','was','to','remove']);
  -- A new file is named by the id that the picture gets.
  if private.is_hidden('photo', v_id) or v_known = (p_changes ->> 'path' is not null)
     or not (v_known or coalesce(split_part(p_changes ->> 'path', '/', 3) = v_id
       and private.is_fresh_upload(p_changes ->> 'path', p_user), false)) then
    raise exception 'Unknown photograph' using errcode = '22023';
  end if;
  if p_changes ? 'remove' then
    if p_changes -> 'remove' <> 'true'::jsonb or v_to is not null or not v_known then
      raise exception 'Invalid photograph' using errcode = '22023';
    end if;
    perform private.require_evidence(p_changes);
    return;
  end if;
  perform private.only_keys(v_to, array['kind','description','date_text','events','people']);
  if char_length(btrim(coalesce(v_to ->> 'description', ''))) not between 1 and 2000
     or char_length(btrim(coalesce(v_to ->> 'date_text', ''))) not between 1 and 100
     or coalesce(v_to ->> 'kind', '') not in ('photo','document')
     or char_length(p_changes ->> 'evidence') > 2000
     or jsonb_typeof(v_to -> 'people') is distinct from 'array'
     or jsonb_typeof(v_to -> 'events') is distinct from 'array' then
    raise exception 'Invalid description of a photograph' using errcode = '22023';
  end if;
  if jsonb_array_length(v_to -> 'events') not between 1 and 20
     or (select count(distinct e.id) from jsonb_array_elements_text(v_to -> 'events') q
         join public.events e on e.id = q) <> jsonb_array_length(v_to -> 'events') then
    raise exception 'A photograph belongs to an event' using errcode = '22023';
  end if;
  if jsonb_array_length(v_to -> 'people') > 60
     or exists (
       select 1 from jsonb_to_recordset(v_to -> 'people') as q(id text, name text, x real, y real)
       where num_nonnulls(q.id, q.name) <> 1 or char_length(btrim(q.name)) not between 1 and 300
         or (q.id is not null and not exists (select 1 from public.people p where p.id = q.id))
         or num_nonnulls(q.x, q.y) = 1 or q.x not between 0 and 1 or q.y not between 0 and 1)
     or (select count(q ->> 'id') - count(distinct q ->> 'id') from jsonb_array_elements(v_to -> 'people') q) <> 0 then
    raise exception 'Invalid people on a photograph' using errcode = '22023';
  end if;
end
$fn$;

create function private.apply_photo(p_user uuid, p_changes jsonb) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_to jsonb := p_changes -> 'to';
  v_id uuid;
begin
  lock table public.photos, public.photo_people, public.photo_events in share row exclusive mode;
  perform private.check_photo(p_user, p_changes);
  v_id := (p_changes ->> 'id')::uuid;
  if p_changes ? 'remove' then
    insert into public.hidden_records(record_kind, record_id, hidden_by)
    values ('photo', v_id::text, (select auth.uid()));
    return;
  end if;
  if private.photo_state(v_id::text) is distinct from nullif(p_changes -> 'was', 'null'::jsonb) then
    raise exception 'The photograph has changed since' using errcode = '40001';
  end if;
  if p_changes ->> 'path' is not null then
    insert into public.photos(id, path, kind, description, date_text) values (
      v_id, p_changes ->> 'path', v_to ->> 'kind', btrim(v_to ->> 'description'), btrim(v_to ->> 'date_text'));
  end if;
  update public.photos f set kind = v_to ->> 'kind', description = btrim(v_to ->> 'description'),
    date_text = btrim(v_to ->> 'date_text'), revision = f.revision + 1 where f.id = v_id;
  delete from public.photo_people q where q.photo_id = v_id;
  insert into public.photo_people(photo_id, person_id, name, x, y)
  select v_id, q.id, btrim(q.name), q.x, q.y
  from jsonb_to_recordset(v_to -> 'people') as q(id text, name text, x real, y real);
  delete from public.photo_events q where q.photo_id = v_id;
  insert into public.photo_events(photo_id, event_id)
  select v_id, q from jsonb_array_elements_text(v_to -> 'events') q;
end
$fn$;

/* ---------- portrait ---------- */

create function private.check_portrait(p_user uuid, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  perform private.only_keys(p_changes, array['was','path']);
  if not (p_changes ?& array['was','path'])
     or (p_changes ->> 'path' is null) = (p_changes ->> 'was' is null) and p_changes ->> 'path' is null
     or (p_changes ->> 'path' is not null and not private.is_fresh_upload(p_changes ->> 'path', p_user)) then
    raise exception 'Invalid portrait' using errcode = '22023';
  end if;
end
$fn$;

create function private.apply_portrait(p_person_id text, p_user uuid, p_changes jsonb) returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  lock table public.portraits in share row exclusive mode;
  perform private.check_portrait(p_user, p_changes);
  if (select f.path from public.portraits f where f.person_id = p_person_id) is distinct from p_changes ->> 'was' then
    raise exception 'The portrait has changed since' using errcode = '40001';
  end if;
  if p_changes ->> 'path' is null then
    delete from public.portraits f where f.person_id = p_person_id;
  else
    insert into public.portraits(person_id, path) values (p_person_id, p_changes ->> 'path')
    on conflict (person_id) do update set path = excluded.path;
  end if;
end
$fn$;

/* ---------- removal ---------- */

create function private.check_removal(p_person_id text, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  perform private.only_keys(p_changes, array['evidence']);
  perform private.require_evidence(p_changes);
  if exists (select 1 from public.family_memberships m where m.person_id = p_person_id) then
    raise exception 'This person has an account' using errcode = '22023';
  end if;
end
$fn$;

/* ---------- one door in, one door out ---------- */

create function private.check_family_change(p_kind text, p_person_id text, p_user uuid, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if p_user is null or not exists (select 1 from public.people p where p.id = p_person_id)
     or private.is_hidden('person', p_person_id) then
    raise exception 'A proposal needs a person and an author' using errcode = '22023';
  end if;
  case p_kind
    when 'edit' then perform private.check_family_edit(p_person_id, p_user, p_changes);
    when 'relative' then perform private.check_relative(p_person_id, p_changes);
    when 'photo' then perform private.check_photo(p_user, p_changes);
    when 'portrait' then perform private.check_portrait(p_user, p_changes);
    when 'removal' then perform private.check_removal(p_person_id, p_changes);
    else raise exception 'Unknown kind of proposal' using errcode = '22023';
  end case;
end
$fn$;

create or replace function public.submit_family_change_request(
  p_kind text, p_person_id text, p_proposed_changes jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  if not private.can_read_family() then
    raise exception 'Family membership required' using errcode = '42501';
  end if;
  perform private.check_family_change(p_kind, p_person_id, (select auth.uid()), p_proposed_changes);
  insert into public.family_change_requests(requested_by, person_id, kind, proposed_changes)
  values ((select auth.uid()), p_person_id, p_kind, p_proposed_changes)
  returning id into v_id;
  return v_id;
end
$fn$;

create or replace function public.review_family_change_request(
  p_request_id uuid, p_decision text, p_note text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $fn$
declare
  r public.family_change_requests%rowtype;
begin
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then
    raise exception 'Invalid review decision' using errcode = '22023';
  end if;
  select * into r from public.family_change_requests q
    where q.id = p_request_id and q.status = 'pending' for update;
  if not found then
    raise exception 'No pending change request' using errcode = '22023';
  end if;
  if p_decision = 'approved' then
    perform private.check_family_change(r.kind, r.person_id, r.requested_by, r.proposed_changes);
    case r.kind
      when 'edit' then perform private.apply_family_edit(r.person_id, r.requested_by, r.proposed_changes);
      when 'relative' then perform private.apply_relative(r.person_id, r.proposed_changes);
      when 'photo' then perform private.apply_photo(r.requested_by, r.proposed_changes);
      when 'portrait' then perform private.apply_portrait(r.person_id, r.requested_by, r.proposed_changes);
      when 'removal' then
        insert into public.hidden_records(record_kind, record_id, hidden_by)
        values ('person', r.person_id, (select auth.uid()));
    end case;
  end if;
  update public.family_change_requests q
  set status = p_decision, reviewed_by = (select auth.uid()),
      reviewed_at = clock_timestamp(), review_note = p_note
  where q.id = r.id;
  return r.id;
end
$fn$;

-- An author may take back what nobody has looked at yet.
create function public.withdraw_family_change_request(p_request_id uuid) returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  delete from public.family_change_requests q
  where q.id = p_request_id and q.status = 'pending' and q.requested_by = (select auth.uid())
    and private.can_read_family();
  if not found then
    raise exception 'No pending change request' using errcode = '22023';
  end if;
end
$fn$;

-- The whole family sees what is waiting and who proposed it. Photographs that wait are files, and those stay closed.
create function public.family_pending_changes()
returns table (
  id uuid, kind text, person_id text, proposed_changes jsonb, created_at timestamptz, author text, mine boolean
)
language sql stable security definer set search_path = ''
as $$
  select q.id, q.kind, q.person_id, q.proposed_changes, q.created_at, p.display_name,
    coalesce(q.requested_by = (select auth.uid()), false)
  from public.family_change_requests q
  left join public.family_memberships m on m.user_id = q.requested_by
  left join public.people p on p.id = m.person_id
  where q.status = 'pending' and (select private.can_read_family())
  order by q.created_at, q.id
$$;

create function public.restore_hidden_record(p_kind text, p_id text) returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  delete from public.hidden_records h where h.record_kind = p_kind and h.record_id = p_id;
  if not found then
    raise exception 'Nothing to bring back' using errcode = '22023';
  end if;
end
$fn$;

do $grants$
declare
  f text;
begin
  foreach f in array array[
    'private.require_evidence(jsonb)', 'private.only_keys(jsonb,text[])', 'private.is_hidden(text,text)',
    'private.is_fresh_upload(text,uuid)', 'private.check_family_edit(text,uuid,jsonb)',
    'private.apply_family_edit(text,uuid,jsonb)', 'private.family_for(text,text,text)',
    'private.check_relative(text,jsonb)', 'private.join_family(text,text,text)', 'private.apply_relative(text,jsonb)',
    'private.photo_state(text)', 'private.check_photo(uuid,jsonb)', 'private.apply_photo(uuid,jsonb)',
    'private.check_portrait(uuid,jsonb)', 'private.apply_portrait(text,uuid,jsonb)', 'private.check_removal(text,jsonb)',
    'private.check_family_change(text,text,uuid,jsonb)', 'public.withdraw_family_change_request(uuid)',
    'public.family_pending_changes()', 'public.restore_hidden_record(text,text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end
$grants$;
grant execute on function public.withdraw_family_change_request(uuid) to authenticated;
grant execute on function public.family_pending_changes() to authenticated;
grant execute on function public.restore_hidden_record(text,text) to authenticated;

/* ---------- files ---------- */

-- The table of edits names its authors, so an administrator may see who is behind each account.
create policy membership_read_admin on public.family_memberships
for select to authenticated using ((select private.can_admin_family()));

-- Approved, so it belongs to the archive. The small copy follows the full one.
create function private.is_archived_file(p_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.photos f where f.path = replace(p_name, '/preview.', '/full.'))
    or exists (select 1 from public.portraits f where f.path = replace(p_name, '/preview.', '/full.'))
$$;
revoke all on function private.is_archived_file(text) from public, anon, authenticated;

-- A proposed photograph is seen only by its author and the administrators until it is approved.
create function private.can_see_archive_file(p_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.can_read_family() and (
    private.can_admin_family()
    or split_part(p_name, '/', 1) = 'proposals' and split_part(p_name, '/', 2) = (select auth.uid())::text
    or (split_part(p_name, '/', 1) <> 'proposals' or private.is_archived_file(p_name))
      -- What was taken away is closed together with its file.
      and not exists (
        select 1 from public.photos f join public.hidden_records h on h.record_kind = 'photo' and h.record_id = f.id::text
        where f.path = replace(p_name, '/preview.', '/full.'))
  )
$$;
create function private.can_propose_archive_file(p_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.can_read_family()
    and p_name ~ ('^proposals/' || (select auth.uid())::text || '/[0-9a-f-]{36}/(full|preview)\.(webp|jpg)$')
$$;
create function private.can_withdraw_archive_file(p_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.can_propose_archive_file(p_name) and not private.is_archived_file(p_name)
$$;
revoke all on function private.can_see_archive_file(text) from public, anon;
revoke all on function private.can_propose_archive_file(text) from public, anon;
revoke all on function private.can_withdraw_archive_file(text) from public, anon;
grant execute on function private.can_see_archive_file(text) to authenticated;
grant execute on function private.can_propose_archive_file(text) to authenticated;
grant execute on function private.can_withdraw_archive_file(text) to authenticated;

drop policy family_archive_read on storage.objects;
create policy family_archive_read on storage.objects
for select to authenticated using (bucket_id = 'family-archive' and private.can_see_archive_file(name));
-- An editor proposes like everyone else. Only an administrator touches the files of the archive directly.
drop policy family_archive_insert on storage.objects;
create policy family_archive_insert on storage.objects
for insert to authenticated with check (bucket_id = 'family-archive' and (select private.can_admin_family()));
drop policy family_archive_update on storage.objects;
create policy family_archive_update on storage.objects
for update to authenticated using (bucket_id = 'family-archive' and (select private.can_admin_family()))
with check (bucket_id = 'family-archive' and (select private.can_admin_family()));
drop policy family_archive_delete on storage.objects;
create policy family_archive_delete on storage.objects
for delete to authenticated using (bucket_id = 'family-archive' and (select private.can_admin_family()));
create policy family_archive_propose on storage.objects
for insert to authenticated with check (bucket_id = 'family-archive' and private.can_propose_archive_file(name));
create policy family_archive_withdraw on storage.objects
for delete to authenticated using (bucket_id = 'family-archive' and private.can_withdraw_archive_file(name));
