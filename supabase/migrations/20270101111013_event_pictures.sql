-- A new event may bring one photograph of itself. Both wait for the same decision and join the archive together.

create function private.check_event_picture(p_kind text, p_user uuid, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_events jsonb := p_changes -> 'events';
  v_picture jsonb;
begin
  if p_kind <> 'edit' or jsonb_typeof(v_events) is distinct from 'array' or not exists (
       select 1 from jsonb_array_elements(v_events) e where e ? 'picture') then
    return;
  end if;
  v_picture := v_events #> '{0,picture}';
  -- One event, a new one, with a date: the picture stands at that time of the life.
  if jsonb_array_length(v_events) <> 1 or v_events #>> '{0,id}' is not null
     or jsonb_typeof(v_events #> '{0,to}') is distinct from 'object'
     or char_length(btrim(coalesce(v_events #>> '{0,to,date_text}', ''))) not between 1 and 100
     or jsonb_typeof(v_picture) is distinct from 'object' then
    raise exception 'A picture needs a new event with a date' using errcode = '22023';
  end if;
  perform private.only_keys(v_picture, array['path','description']);
  if char_length(btrim(coalesce(v_picture ->> 'description', ''))) not between 1 and 2000
     or not coalesce(private.is_fresh_upload(v_picture ->> 'path', p_user), false)
     or not pg_input_is_valid(split_part(v_picture ->> 'path', '/', 3), 'uuid')
     or v_picture ->> 'path' is not distinct from p_changes #>> '{document,path}' then
    raise exception 'Invalid picture of an event' using errcode = '22023';
  end if;
end
$fn$;

create function private.keep_event_picture(p_changes jsonb, p_event_id text) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_picture jsonb := p_changes #> '{events,0,picture}';
  v_id uuid;
begin
  if v_picture is null or p_event_id is null then
    return;
  end if;
  v_id := split_part(v_picture ->> 'path', '/', 3)::uuid;
  insert into public.photos(id, path, kind, description, date_text)
  select v_id, v_picture ->> 'path', 'photo', btrim(v_picture ->> 'description'), e.date_text
  from public.events e where e.id = p_event_id;
  insert into public.photo_events(photo_id, event_id) values (v_id, p_event_id);
  -- At a wedding nobody is taken for the only one on the picture.
  insert into public.photo_people(photo_id, person_id)
  select v_id, e.person_id from public.events e where e.id = p_event_id and e.person_id is not null;
end
$fn$;

/* ---------- the same functions as before, now with the picture ---------- */

create or replace function private.check_family_change(p_kind text, p_person_id text, p_user uuid, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if p_user is null or not exists (select 1 from public.people p where p.id = p_person_id)
     or private.is_hidden('person', p_person_id) then
    raise exception 'A proposal needs a person and an author' using errcode = '22023';
  end if;
  perform private.check_ground(p_kind, p_person_id, p_user, p_changes);
  perform private.check_event_picture(p_kind, p_user, p_changes);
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

create or replace function private.keep_document(p_changes jsonb, p_person_id text, p_event_id text) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_paper jsonb := p_changes -> 'document';
  v_id uuid;
begin
  perform private.keep_event_picture(p_changes, p_event_id);
  if v_paper is null then
    return;
  end if;
  -- The address stands among the proofs of the event, or of the person when no event is told of.
  if v_paper ->> 'url' is not null then
    insert into public.citations(person_id, event_id, source_text, page) values (
      case when p_event_id is null then p_person_id end, p_event_id, btrim(v_paper ->> 'description'), v_paper ->> 'url');
  end if;
  if v_paper ->> 'path' is null then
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

revoke all on function private.check_event_picture(text, uuid, jsonb) from public, anon, authenticated;
revoke all on function private.keep_event_picture(jsonb, text) from public, anon, authenticated;
