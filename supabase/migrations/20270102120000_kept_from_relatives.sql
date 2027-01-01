-- What the site never shows to relatives cannot be asked for directly either.
-- Nothing is deleted, and a family administrator reads everything as before.

-- The raw text of every version, also of what later versions have taken back. The site never reads it.
alter policy family_read on public.gedcom_records using ((select private.can_admin_family()));

-- Whoever is put away, and what is told of them. Each list is made once for a query.
create function private.hidden_people() returns text[]
language sql stable security definer set search_path = ''
as $$ select coalesce(array_agg(h.record_id), '{}') from public.hidden_records h where h.record_kind = 'person' $$;
create function private.hidden_people_events() returns text[]
language sql stable security definer set search_path = ''
as $$ select coalesce(array_agg(e.id), '{}') from public.events e where e.person_id = any (private.hidden_people()) $$;
create function private.hidden_people_citations() returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(c.id), '{}') from public.citations c
  where c.person_id = any (private.hidden_people()) or c.event_id = any (private.hidden_people_events())
$$;
revoke all on function private.hidden_people(), private.hidden_people_events(), private.hidden_people_citations()
  from public, anon, authenticated;
grant execute on function private.hidden_people(), private.hidden_people_events(), private.hidden_people_citations()
  to authenticated;

alter policy family_read on public.people using (
  (select private.can_read_family()) and (id <> all ((select private.hidden_people())::text[]) or (select private.can_admin_family())));
alter policy family_read on public.family_members using (
  (select private.can_read_family()) and (person_id <> all ((select private.hidden_people())::text[]) or (select private.can_admin_family())));
-- A marriage has no person of its own.
alter policy family_read on public.events using (
  (select private.can_read_family()) and (person_id is null or person_id <> all ((select private.hidden_people())::text[])
    or (select private.can_admin_family())));
alter policy family_read on public.citations using (
  (select private.can_read_family()) and (id <> all ((select private.hidden_people_citations())::text[]) or (select private.can_admin_family())));
alter policy family_read on public.citation_readings using (
  (select private.can_read_family()) and (citation_id <> all ((select private.hidden_people_citations())::text[])
    or (select private.can_admin_family())));
