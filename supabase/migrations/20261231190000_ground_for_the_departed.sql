-- Facts about people who have passed away need a ground, and a document may stand beside it.
-- The living are not asked for one, and their documents are not kept here at all.

-- A document may come without a date. A photograph still needs one.
alter table public.photos alter column date_text drop not null;
alter table public.photos add constraint photos_dated_check check (kind = 'document' or date_text is not null);

/* ---------- who has passed away ---------- */

create function private.year_of(p_date text) returns integer
language sql immutable set search_path = ''
as $$ select ((regexp_match(p_date, '\m\d{4}\M'))[1])::integer $$;

-- Known by a death or a burial, or by years that nobody lives to: their own, or those of a descendant,
-- since every generation adds at least fifteen. Of whom nothing is known, that one counts as living.
create function private.has_passed(p_person_id text) returns boolean
language sql stable security definer set search_path = ''
as $$
  with recursive line(id, depth) as (
    select p_person_id, 0
    union
    select c.person_id, l.depth + 1
    from line l
    join public.family_members f on f.person_id = l.id and f.role <> 'child'
    join public.family_members c on c.family_id = f.family_id and c.role = 'child'
    where l.depth < 8
  ), told as (
    select e.id, e.kind, e.date_text, l.depth, 0 as grown
    from line l join public.events e on e.person_id = l.id
    union all
    select e.id, e.kind, e.date_text, l.depth, 15
    from line l
    join public.family_members f on f.person_id = l.id and f.role <> 'child'
    join public.events e on e.family_id = f.family_id
  )
  select exists (
    select 1 from told t
    where not private.is_hidden('event', t.id) and (
      (t.depth = 0 and t.kind in ('DEAT','BURI'))
      or private.year_of(t.date_text) <= extract(year from now()) - 110 + 15 * t.depth + t.grown)
  )
$$;

-- The page asks this before it shows the field for a ground and the one for a document.
create function public.family_person_passed(p_person_id text) returns boolean
language sql stable security definer set search_path = ''
as $$ select private.can_read_family() and private.has_passed(p_person_id) $$;

/* ---------- the ground of a proposal ---------- */

create function private.check_ground(p_kind text, p_person_id text, p_user uuid, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_past boolean;
  v_paper jsonb := p_changes -> 'document';
begin
  if p_kind = 'photo' and p_changes #>> '{to,kind}' = 'document' and not private.has_passed(p_person_id) then
    raise exception 'Documents of the living are not kept' using errcode = '22023';
  end if;
  if p_kind not in ('edit','relative') then
    return;
  end if;
  if jsonb_typeof(coalesce(p_changes -> 'evidence', '""')) <> 'string' or char_length(p_changes ->> 'evidence') > 2000
     or jsonb_typeof(coalesce(p_changes -> 'events', '[]')) <> 'array'
     or jsonb_typeof(coalesce(p_changes -> 'addresses', '[]')) <> 'array' then
    raise exception 'Invalid proposal' using errcode = '22023';
  end if;
  if p_kind = 'edit' then
    -- Whoever tells of a death speaks of someone who has passed away.
    v_past := private.has_passed(p_person_id) or exists (
      select 1 from jsonb_array_elements(coalesce(p_changes -> 'events', '[]')) e
      where e ->> 'kind' in ('DEAT','BURI') and e ? 'to');
  else
    v_past := exists (
      select 1 from jsonb_array_elements(coalesce(p_changes -> 'events', '[]')) e
      where private.year_of(e ->> 'date_text') <= extract(year from now()) - 110
        or (e ->> 'kind' in ('DEAT','BURI')
          and (coalesce(btrim(e ->> 'date_text'), '') <> '' or coalesce(btrim(e ->> 'place'), '') <> '')));
  end if;
  -- Taking something away always needs a reason.
  if v_past or (p_kind = 'edit' and exists (
       select 1 from jsonb_array_elements(coalesce(p_changes -> 'events', '[]') || coalesce(p_changes -> 'addresses', '[]')) e
       where e ? 'remove')) then
    perform private.require_evidence(p_changes);
  end if;
  if v_paper is null then
    return;
  end if;
  if not v_past then
    raise exception 'Documents of the living are not kept' using errcode = '22023';
  end if;
  perform private.only_keys(v_paper, array['path','description']);
  if char_length(btrim(coalesce(v_paper ->> 'description', ''))) not between 1 and 2000
     or not coalesce(private.is_fresh_upload(v_paper ->> 'path', p_user), false)
     or not pg_input_is_valid(split_part(v_paper ->> 'path', '/', 3), 'uuid') then
    raise exception 'Invalid document' using errcode = '22023';
  end if;
end
$fn$;

-- An approved document joins the pictures of the archive, tied to the person and to the event it proves.
create function private.keep_document(p_changes jsonb, p_person_id text, p_event_id text) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_paper jsonb := p_changes -> 'document';
  v_id uuid;
begin
  if v_paper is null then
    return;
  end if;
  v_id := split_part(v_paper ->> 'path', '/', 3)::uuid;
  insert into public.photos(id, path, kind, description, date_text) values (
    v_id, v_paper ->> 'path', 'document', btrim(v_paper ->> 'description'),
    (select e.date_text from public.events e where e.id = p_event_id and btrim(e.date_text) <> ''));
  insert into public.photo_people(photo_id, person_id) values (v_id, p_person_id);
  if p_event_id is not null then
    insert into public.photo_events(photo_id, event_id) values (v_id, p_event_id);
  end if;
end
$fn$;

/* ---------- the same functions as before, now with a document and without a ground for the living ---------- */

create or replace function private.check_family_edit(p_person_id text, p_user uuid, p_changes jsonb) returns void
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
    if k not in ('evidence','document','person','events','addresses') then
      raise exception 'Unknown part of an edit' using errcode = '22023';
    end if;
  end loop;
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

create or replace function private.apply_family_edit(p_person_id text, p_user uuid, p_changes jsonb) returns void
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
  -- The event that a document belongs to, if the edit tells of one.
  v_told text;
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
      v_told := v_id;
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
    v_told := v_event.id;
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
  perform private.keep_document(p_changes, p_person_id, v_told);
end
$fn$;

create or replace function private.check_relative(p_person_id text, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_item jsonb;
begin
  perform private.only_keys(p_changes, array['evidence','document','link','family_id','name','sex','events']);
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

create or replace function private.apply_relative(p_person_id text, p_changes jsonb) returns void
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
  perform private.keep_document(p_changes, v_new, null);
end
$fn$;

create or replace function private.check_family_change(p_kind text, p_person_id text, p_user uuid, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if p_user is null or not exists (select 1 from public.people p where p.id = p_person_id)
     or private.is_hidden('person', p_person_id) then
    raise exception 'A proposal needs a person and an author' using errcode = '22023';
  end if;
  perform private.check_ground(p_kind, p_person_id, p_user, p_changes);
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

do $grants$
declare
  f text;
begin
  foreach f in array array[
    'private.year_of(text)', 'private.has_passed(text)', 'private.check_ground(text,text,uuid,jsonb)',
    'private.keep_document(jsonb,text,text)', 'public.family_person_passed(text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end
$grants$;
grant execute on function public.family_person_passed(text) to authenticated;
