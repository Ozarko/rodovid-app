-- Where a living relative lives now is told only as far as the village or the town.
-- The whole address is read by the person and by family administrators. Nothing is deleted or rewritten.

-- A part of an address without its street, house or flat. What is left of "12 Synthetic Street" is nothing.
create function private.without_street(p_part text) returns text
language sql immutable set search_path = ''
as $$
  select btrim(regexp_replace(regexp_replace(lower(p_part),
    '(^|[[:space:]])(вул|просп|пр-т|бульв|бул\.|пров|площ|пл\.|майдан|наб\.|набереж|буд|корп|кв\.|кварт|хата|хаті|під.їзд|street|str\.|st\.|avenue|ave|road|rd\.|lane|drive|apt|ulica|ul\.|№|#).*$', ''),
    '[0-9].*$', ''))
$$;
create function private.bare_place(p_part text) returns text
language sql immutable set search_path = ''
as $$ select regexp_replace(btrim(lower(p_part)), '^(с\.|м\.|смт\.?|село|місто|селище|хутір|х\.)[[:space:]]*', '') $$;

-- Only what is surely a country, a region or a settlement stays. An unknown word may be a street, so it goes.
create function private.short_address(p_address text) returns text
language sql stable security definer set search_path = ''
as $$
  with parts as (
    select n, btrim(left(btrim(part), char_length(private.without_street(btrim(part))))) as part
    from unnest(string_to_array(p_address, ',')) with ordinality as t(part, n)
  )
  select string_agg(p.part, ', ' order by p.n) from parts p
  where p.part <> '' and (
    lower(p.part) in ('україна','польща','словаччина','чехія','німеччина','австрія','італія','іспанія','португалія','франція',
      'велика британія','ірландія','сша','канада','ізраїль','литва','латвія','естонія','румунія','угорщина','молдова')
    or lower(p.part) ~ '^[^[:space:]]+[[:space:]](область|обл\.?|район|р-н|громада)$'
    or lower(p.part) ~ '^(с\.|м\.|смт\.?|село|місто|селище)[[:space:]]*[^[:space:]]+$'
    or exists (
      select 1 from public.events e, unnest(string_to_array(e.place, ',')) as known(part)
      where private.bare_place(known.part) = private.bare_place(p.part) and private.without_street(known.part) = btrim(lower(known.part)))
  )
$$;

-- A home of the past, a home of somebody who has died and a home of one's own are read whole.
create function private.sees_whole_home(p_person_id text, p_to_date text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.can_read_family() and (private.can_admin_family() or p_to_date is not null
    or exists (select 1 from public.family_memberships m where m.user_id = (select auth.uid()) and m.person_id = p_person_id)
    or private.has_passed(p_person_id))
$$;
alter policy family_read on public.person_addresses using (private.sees_whole_home(person_id, to_date));

create function public.person_homes(p_person_id text)
returns table (id uuid, address text, from_date text, to_date text, short boolean)
language sql stable security definer set search_path = ''
as $$
  select a.id,
    case when t.cut then concat_ws(' ', s.words, '…') else a.address end, a.from_date, a.to_date, t.cut
  from public.person_addresses a
  cross join lateral (select case when private.sees_whole_home(a.person_id, a.to_date) then a.address
    else private.short_address(a.address) end as words) s
  cross join lateral (select regexp_replace(coalesce(s.words, ''), '[[:space:],]+', '', 'g')
    <> regexp_replace(a.address, '[[:space:],]+', '', 'g') as cut) t
  where a.person_id = p_person_id and (select private.can_read_family())
    and ((select private.can_admin_family())
      or not (private.is_hidden('address', a.id::text) or private.is_hidden('person', a.person_id)))
  order by a.id
$$;

-- An address of the living that waits for an answer is seen only by its author and the administrators, like a contact.
create or replace function public.family_pending_changes()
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
    and ((select private.can_admin_family()) or q.requested_by = (select auth.uid())
      or (q.kind <> 'contact'
        and coalesce(q.proposed_changes #>> '{document,paper}', q.proposed_changes #>> '{to,paper}') is null
        and (coalesce(q.proposed_changes -> 'addresses', '[]') = '[]' or private.has_passed(q.person_id))))
  order by q.created_at, q.id
$$;

revoke all on function private.without_street(text), private.bare_place(text), private.short_address(text),
  private.sees_whole_home(text, text), public.person_homes(text) from public, anon, authenticated;
grant execute on function private.sees_whole_home(text, text), public.person_homes(text) to authenticated;
