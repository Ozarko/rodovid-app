-- A child may be given both parents, even when the two have no family in the tree yet.

-- The place of a person in a family: by the sex, or by the families they founded when nobody wrote it down.
create function private.place_of(p_person_id text) returns text
language sql stable security definer set search_path = ''
as $$
  select case p.sex when 'M' then 'husband' when 'F' then 'wife' else (
    select min(m.role) from public.family_members m
    where m.person_id = p.id and m.role <> 'child' having count(distinct m.role) = 1
  ) end
  from public.people p where p.id = p_person_id
$$;
revoke all on function private.place_of(text) from public, anon, authenticated;

create or replace function private.check_relative(p_person_id text, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_item jsonb;
  v_partner text := p_changes ->> 'partner_id';
begin
  perform private.only_keys(p_changes, array['evidence','document','link','family_id','partner_id','name','sex','events']);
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
  -- The other parent of a child is someone from the tree who can take the other place in a family.
  if v_partner is not null and (
    p_changes ->> 'link' <> 'child' or p_changes ->> 'family_id' is not null or v_partner = p_person_id
    or not exists (select 1 from public.people p where p.id = v_partner)
    or private.is_hidden('person', v_partner)
    or private.place_of(v_partner) = private.place_of(p_person_id)
  ) then
    raise exception 'Invalid second parent' using errcode = '22023';
  end if;
  perform private.family_for(p_person_id, p_changes ->> 'link', p_changes ->> 'family_id');
end
$fn$;

create or replace function private.apply_relative(p_person_id text, p_changes jsonb) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_link text := p_changes ->> 'link';
  v_partner text := p_changes ->> 'partner_id';
  v_family text;
  v_new text;
  v_anchor_role text;
  v_role text;
begin
  -- Two approvals for one family wait for each other, so a place in it cannot be given twice.
  lock table public.family_members in share row exclusive mode;
  perform private.check_relative(p_person_id, p_changes);
  v_family := private.family_for(p_person_id, v_link, p_changes ->> 'family_id');
  if v_partner is not null then
    -- The two may have got a family of their own since the proposal was written.
    select m.family_id into v_family
    from public.family_members m join public.family_members o on o.family_id = m.family_id
    where m.person_id = p_person_id and m.role <> 'child' and o.person_id = v_partner and o.role <> 'child'
    order by m.family_id limit 1;
  end if;
  select case when p.sex = 'F' then 'wife' else 'husband' end into v_anchor_role
  from public.people p where p.id = p_person_id;
  -- Of two people whose sex nobody wrote down, one still has to take the other place.
  if v_link = 'spouse' and p_changes ->> 'sex' is not null
     and exists (select 1 from public.people p where p.id = p_person_id and p.sex is null) then
    v_anchor_role := case p_changes ->> 'sex' when 'M' then 'wife' else 'husband' end;
  end if;
  if v_link = 'child' then
    v_anchor_role := coalesce(private.place_of(p_person_id),
      case private.place_of(v_partner) when 'husband' then 'wife' else 'husband' end);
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
    if v_partner is not null then
      perform private.join_family(v_family, v_partner, case v_anchor_role when 'husband' then 'wife' else 'husband' end);
    end if;
  end if;
  perform private.join_family(v_family, v_new, v_role);
  insert into public.events(person_id, kind, date_text, place)
  select v_new, e ->> 'kind', nullif(btrim(e ->> 'date_text'), ''), nullif(btrim(e ->> 'place'), '')
  from jsonb_array_elements(coalesce(p_changes -> 'events', '[]')) e
  where coalesce(btrim(e ->> 'date_text'), '') <> '' or coalesce(btrim(e ->> 'place'), '') <> '';
  perform private.keep_document(p_changes, v_new, null);
end
$fn$;
