-- A couple may sign at the registry and be wed in church on different days. The second says so by its name.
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
    -- A wedding may only say that it was the vows in church.
    v_kind := coalesce((select e.kind from public.events e where e.id = v_item ->> 'id'), v_item ->> 'kind');
    if v_item ? 'to' and (case when v_kind = 'EVEN'
         then char_length(btrim(coalesce(v_item #>> '{to,title}', ''))) not between 1 and 100
         else v_item #>> '{to,title}' is not null
           and (v_kind <> 'MARR' or v_item #>> '{to,title}' <> 'Вінчання') end) then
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
