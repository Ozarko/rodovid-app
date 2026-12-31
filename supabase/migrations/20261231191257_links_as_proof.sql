-- A document that proves a change may be an address on a site, such as FamilySearch, a file, or both.

create or replace function private.check_ground(p_kind text, p_person_id text, p_user uuid, p_changes jsonb) returns void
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
  perform private.only_keys(v_paper, array['path','url','description']);
  if char_length(btrim(coalesce(v_paper ->> 'description', ''))) not between 1 and 2000
     or num_nonnulls(v_paper ->> 'path', v_paper ->> 'url') = 0
     or (v_paper ->> 'path' is not null and (
       not coalesce(private.is_fresh_upload(v_paper ->> 'path', p_user), false)
       or not pg_input_is_valid(split_part(v_paper ->> 'path', '/', 3), 'uuid')))
     -- An address is opened by the whole family, so nothing but a page of a site may stand here.
     or char_length(v_paper ->> 'url') > 2000
     or v_paper ->> 'url' !~ '^https?://[[:alnum:]-]+(\.[[:alnum:]-]+)+(:[0-9]+)?([/?#][^[:space:]<>"]*)?$' then
    raise exception 'Invalid document' using errcode = '22023';
  end if;
end
$fn$;

-- An approved document joins the archive: its file among the pictures, its address among the proofs.
create or replace function private.keep_document(p_changes jsonb, p_person_id text, p_event_id text) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_paper jsonb := p_changes -> 'document';
  v_id uuid;
begin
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
