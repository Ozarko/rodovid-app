-- The living may keep a few kinds of documents: a certificate, a diploma, an award. Whoever brings one names its kind,
-- nobody else in the family sees it while it waits, and an administrator looks at it before it joins the archive.
-- Only the kinds of this list are taken. A passport, a tax number, medical and bank papers have none.
-- What the archive keeps about those who have passed away stays as it was, and so does the guard of readings.

create table public.paper_kinds (
  kind text primary key check (kind ~ '^[a-z]{1,40}$'),
  position smallint not null unique
);
insert into public.paper_kinds(kind, position) values
  ('birth', 1), ('marriage', 2), ('school', 3), ('diploma', 4), ('award', 5), ('other', 6);

-- The kind that the author named. Documents of the departed are told only in words.
create table public.photo_papers (
  photo_id uuid primary key references public.photos(id) on delete cascade,
  kind text not null references public.paper_kinds(kind) on delete restrict
);
create index photo_papers_kind_idx on public.photo_papers(kind);

do $policies$
declare
  t text;
begin
  foreach t in array array['paper_kinds','photo_papers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated, service_role', t);
    execute format(
      'create policy family_read on public.%I for select to authenticated using ((select private.can_read_family()))', t);
  end loop;
end
$policies$;

create function private.require_paper(p_kind jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if jsonb_typeof(p_kind) is distinct from 'string'
     or not exists (select 1 from public.paper_kinds k where k.kind = p_kind #>> '{}') then
    raise exception 'A document of the living needs a kind from the list' using errcode = '22023';
  end if;
end
$fn$;
revoke all on function private.require_paper(jsonb) from public, anon, authenticated;

/* ---------- the same functions as before, now with the kind of a document ---------- */

create or replace function private.check_ground(p_kind text, p_person_id text, p_user uuid, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_past boolean;
  v_paper jsonb := p_changes -> 'document';
begin
  if p_kind = 'photo' then
    if p_changes #>> '{to,kind}' = 'document' and not private.has_passed(p_person_id) then
      perform private.require_paper(p_changes #> '{to,paper}');
    elsif p_changes #> '{to,paper}' is not null then
      raise exception 'Only a document of the living names its kind' using errcode = '22023';
    end if;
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
  if v_past then
    perform private.only_keys(v_paper, array['path','url','description']);
  else
    perform private.only_keys(v_paper, array['path','url','description','paper']);
    perform private.require_paper(v_paper -> 'paper');
  end if;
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
  if v_paper ->> 'paper' is not null then
    insert into public.photo_papers(photo_id, kind) values (v_id, v_paper ->> 'paper');
  end if;
end
$fn$;

create or replace function private.check_photo(p_user uuid, p_changes jsonb) returns void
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
  -- Whether the kind of a document fits has already been decided by check_ground.
  perform private.only_keys(v_to, array['kind','paper','description','date_text','events','people']);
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

create or replace function private.apply_photo(p_user uuid, p_changes jsonb) returns void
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
  -- A photograph has no kind of a document. One edited from the page of a departed relative keeps what it had.
  if v_to ->> 'paper' is not null then
    insert into public.photo_papers(photo_id, kind) values (v_id, v_to ->> 'paper')
    on conflict (photo_id) do update set kind = excluded.kind;
  elsif v_to ->> 'kind' = 'photo' then
    delete from public.photo_papers q where q.photo_id = v_id;
  end if;
end
$fn$;

-- The whole family sees what is waiting, except for documents of the living: the words about one may tell too much,
-- so until the decision they are open only to the author and the administrators, like the file itself.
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
      or coalesce(q.proposed_changes #>> '{document,paper}', q.proposed_changes #>> '{to,paper}') is null)
  order by q.created_at, q.id
$$;
