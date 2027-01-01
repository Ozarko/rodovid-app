-- How to reach a living relative. Members who are signed in read it, and nobody else.
-- An administrator writes at once, everyone else proposes, and people take their own contacts away themselves.
-- What is taken away is erased, not hidden, and a decided proposal keeps the kind of a contact without its value.

-- One form for every value, so nothing but a number, a name or a page of a site can stand behind a link.
create function private.is_contact(p_kind text, p_value text) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(char_length(p_value) <= 300 and case
    when p_kind in ('phone','viber','whatsapp') then p_value ~ '^\+[1-9][0-9]{7,14}$'
    when p_kind = 'email' then p_value ~ '^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$'
    when p_kind = 'telegram' then p_value ~ '^(\+[1-9][0-9]{7,14}|[A-Za-z][A-Za-z0-9_]{3,31})$'
    when p_kind = 'facebook' then p_value ~ '^https://www\.facebook\.com/[A-Za-z0-9._%/?=&-]+$'
    when p_kind = 'instagram' then p_value ~ '^[A-Za-z0-9._]{1,30}$'
    when p_kind = 'link' then p_value ~ '^https://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]+)?([/?#][^[:space:]<>"]*)?$'
    else false
  end, false)
$$;

create table public.person_contacts (
  id uuid primary key default gen_random_uuid(),
  -- Nothing of this outlives the person's place in the tree.
  person_id text not null references public.people(id) on delete cascade,
  kind text not null,
  value text not null,
  constraint person_contacts_value_check check (private.is_contact(kind, value)),
  unique (person_id, kind, value)
);

-- The contacts of someone who has passed away or is put away are shown to nobody.
create function private.can_see_contacts(p_person_id text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.can_read_family() and not private.is_hidden('person', p_person_id)
    and not private.has_passed(p_person_id)
$$;

alter table public.person_contacts enable row level security;
-- Not for trusted tooling either: no export, letter or import has anything to do with contacts.
revoke all on public.person_contacts from public, anon, authenticated, service_role;
grant select on public.person_contacts to authenticated;
create policy family_read on public.person_contacts
for select to authenticated using (private.can_see_contacts(person_id));

/* ---------- a change of one contact ---------- */

-- {to} is a new contact, {id, was, to} another value of a known one, {id, was, remove} takes it away.
create function private.check_contact(p_person_id text, p_changes jsonb) returns void
language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_to jsonb := p_changes -> 'to';
  v_old public.person_contacts%rowtype;
begin
  perform private.only_keys(p_changes, array['id','was','to','remove']);
  if (v_to is null) = (p_changes -> 'remove' is null)
     or (p_changes ? 'remove' and (p_changes -> 'remove' <> 'true'::jsonb or p_changes ->> 'id' is null))
     or (p_changes ->> 'id' is null and p_changes ? 'was') then
    raise exception 'Invalid contact' using errcode = '22023';
  end if;
  if private.has_passed(p_person_id) then
    raise exception 'Contacts are kept only for the living' using errcode = '22023';
  end if;
  if p_changes ->> 'id' is not null then
    perform private.only_keys(p_changes -> 'was', array['kind','value']);
    select * into v_old from public.person_contacts c where c.id::text = p_changes ->> 'id' and c.person_id = p_person_id;
    if not found then
      raise exception 'This contact belongs to someone else' using errcode = '42501';
    end if;
    -- Whoever decides must see what is really kept now.
    if (v_old.kind, v_old.value) is distinct from (p_changes #>> '{was,kind}', p_changes #>> '{was,value}') then
      raise exception 'The contact has changed since' using errcode = '40001';
    end if;
  end if;
  if v_to is null then
    return;
  end if;
  perform private.only_keys(v_to, array['kind','value']);
  if jsonb_typeof(v_to -> 'value') is distinct from 'string' or not private.is_contact(v_to ->> 'kind', v_to ->> 'value') then
    raise exception 'Invalid contact' using errcode = '22023';
  end if;
  if exists (select 1 from public.person_contacts c
       where c.person_id = p_person_id and c.kind = v_to ->> 'kind' and c.value = v_to ->> 'value')
     or (v_old.id is null and (select count(*) from public.person_contacts c where c.person_id = p_person_id) >= 12) then
    raise exception 'This contact is already kept, or there are too many' using errcode = '22023';
  end if;
end
$fn$;

-- Erased together with everything that still waits about it. The proposal under review is settled by its own review.
create function private.forget_contact(p_id uuid, p_request uuid) returns void
language sql security definer set search_path = ''
as $$
  delete from public.person_contacts c where c.id = p_id;
  delete from public.family_change_requests q
  where q.kind = 'contact' and q.status = 'pending' and q.proposed_changes ->> 'id' = p_id::text
    and q.id is distinct from p_request;
$$;

create function private.apply_contact(p_person_id text, p_changes jsonb, p_request uuid) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  -- Two changes of one person wait for each other.
  perform 1 from public.people p where p.id = p_person_id for update;
  perform private.check_contact(p_person_id, p_changes);
  v_id := (p_changes ->> 'id')::uuid;
  if p_changes ? 'remove' then
    perform private.forget_contact(v_id, p_request);
  elsif v_id is null then
    insert into public.person_contacts(person_id, kind, value)
    values (p_person_id, p_changes #>> '{to,kind}', p_changes #>> '{to,value}');
  else
    update public.person_contacts c set kind = p_changes #>> '{to,kind}', value = p_changes #>> '{to,value}' where c.id = v_id;
  end if;
end
$fn$;

/* ---------- the same doors as before, now also for contacts ---------- */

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
    when 'contact' then perform private.check_contact(p_person_id, p_changes);
    else raise exception 'Unknown kind of proposal' using errcode = '22023';
  end case;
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
      when 'contact' then perform private.apply_contact(r.person_id, r.proposed_changes, r.id);
      when 'removal' then
        insert into public.hidden_records(record_kind, record_id, hidden_by)
        values ('person', r.person_id, (select auth.uid()));
    end case;
  end if;
  update public.family_change_requests q
  set status = p_decision, reviewed_by = (select auth.uid()),
      reviewed_at = clock_timestamp(), review_note = p_note,
      -- The history says that a contact was changed, but does not keep the contact.
      proposed_changes = case when q.kind = 'contact'
        then q.proposed_changes #- '{to,value}' #- '{was,value}' else q.proposed_changes end
  where q.id = r.id;
  return r.id;
end
$fn$;

-- A contact that waits is seen only by its author and the administrators, like a document of the living.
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
        and coalesce(q.proposed_changes #>> '{document,paper}', q.proposed_changes #>> '{to,paper}') is null))
  order by q.created_at, q.id
$$;

/* ---------- without waiting ---------- */

-- An administrator would only be approving themselves.
create function public.keep_person_contact(p_person_id text, p_changes jsonb) returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  perform private.check_family_change('contact', p_person_id, (select auth.uid()), p_changes);
  perform private.apply_contact(p_person_id, p_changes, null);
end
$fn$;

-- Nobody has to ask for leave to take away a contact of their own.
create function public.remove_own_contact(p_contact_id uuid) returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  if not exists (
    select 1 from public.person_contacts c
    join public.family_memberships m on m.person_id = c.person_id
    where c.id = p_contact_id and m.user_id = (select auth.uid())
  ) then
    raise exception 'This contact belongs to someone else' using errcode = '42501';
  end if;
  perform private.forget_contact(p_contact_id, null);
end
$fn$;

do $grants$
declare
  f text;
begin
  foreach f in array array[
    'private.is_contact(text,text)', 'private.can_see_contacts(text)', 'private.check_contact(text,jsonb)',
    'private.forget_contact(uuid,uuid)', 'private.apply_contact(text,jsonb,uuid)',
    'public.keep_person_contact(text,jsonb)', 'public.remove_own_contact(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end
$grants$;
grant execute on function private.can_see_contacts(text) to authenticated;
grant execute on function public.keep_person_contact(text,jsonb) to authenticated;
grant execute on function public.remove_own_contact(uuid) to authenticated;
