-- Invite-only family admission, person binding and moderated contributions.
-- This migration contains no family records or account identifiers.

alter table public.family_memberships
  add column person_id text unique references public.people(id) on delete set null;

create function private.can_admin_family() returns boolean
language sql stable security definer set search_path = ''
as $fn$
  select exists (
    select 1 from public.family_memberships m
    where m.user_id = (select auth.uid()) and m.role = 'admin'
  )
$fn$;
revoke all on function private.can_admin_family() from public, anon, authenticated;
grant execute on function private.can_admin_family() to authenticated;

-- Canonical tree and family-archive writes are restricted to administrators.
-- Viewer/editor family members propose changes via the moderation RPC, never
-- directly update canonical rows or archive objects. Draft attachments will
-- need a separate private draft bucket/policies before that feature is enabled.
create or replace function private.can_edit_family() returns boolean
language sql stable security definer set search_path = ''
as $fn$
  select exists (
    select 1 from public.family_memberships m
    where m.user_id = (select auth.uid()) and m.role = 'admin'
  )
$fn$;
revoke all on function private.can_edit_family() from public, anon, authenticated;
grant execute on function private.can_edit_family() to authenticated;

-- Only the trusted invitation service can insert/update/revoke invitations.
-- The service links an invitation to a Supabase Auth user before sending
-- the one-time Auth login link. We never accept a UID, role or person ID
-- from the browser during redemption.
create table public.family_invitations (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  invited_email text not null check (invited_email = lower(btrim(invited_email)) and invited_email <> ''),
  person_id text not null references public.people(id) on delete restrict,
  role text not null check (role in ('viewer','editor')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  claimed_at timestamptz,
  revoked_at timestamptz,
  check (expires_at > created_at and expires_at <= created_at + interval '24 hours'),
  check (num_nonnulls(claimed_at, revoked_at) <= 1)
);

-- Expired rows remain as audit history; revoke an outstanding row before
-- issuing a replacement. Concurrent issues for a UID/person fail closed.
create unique index family_invites_outstanding_user_idx
  on public.family_invitations(auth_user_id)
  where claimed_at is null and revoked_at is null;
create unique index family_invites_outstanding_person_idx
  on public.family_invitations(person_id)
  where claimed_at is null and revoked_at is null;
create index family_invites_created_by_idx on public.family_invitations(created_by);

alter table public.family_invitations enable row level security;
revoke all on public.family_invitations from public, anon, authenticated;
grant select on public.family_invitations to authenticated;
grant select, insert, update, delete on public.family_invitations to service_role;
grant select, insert, update, delete on public.family_memberships to service_role;
create policy family_invitation_admin_read on public.family_invitations
for select to authenticated using ((select private.can_admin_family()));

-- Claim grants exactly the role and person stored by the invitation service.
-- Locking prevents simultaneous redemption. Repeated calls for a current
-- member are idempotent and return their existing role/person binding.
create function public.claim_family_invitation()
returns table(role text, person_id text)
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_uid uuid := (select auth.uid());
  v_invitation public.family_invitations%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if exists(select 1 from public.family_memberships m where m.user_id = v_uid) then
    return query select m.role, m.person_id from public.family_memberships m where m.user_id = v_uid;
    return;
  end if;

  select i.* into v_invitation
  from public.family_invitations i
  join auth.users u on u.id = i.auth_user_id
  where i.auth_user_id = v_uid
    and i.invited_email = lower(btrim(u.email))
    and u.email_confirmed_at is not null
    and i.claimed_at is null
    and i.revoked_at is null
    and i.expires_at > clock_timestamp()
  for update of i;

  if not found then
    -- Another request may have completed while this one waited for the lock.
    if exists(select 1 from public.family_memberships m where m.user_id = v_uid) then
      return query select m.role, m.person_id from public.family_memberships m where m.user_id = v_uid;
      return;
    end if;
    raise exception 'No active family invitation' using errcode = '42501';
  end if;

  -- Recheck after waiting for the row lock.
  if v_invitation.expires_at <= clock_timestamp() then
    raise exception 'Family invitation has expired' using errcode = '42501';
  end if;

  insert into public.family_memberships(user_id, role, person_id)
  values (v_uid, v_invitation.role, v_invitation.person_id)
  on conflict (user_id) do nothing;

  update public.family_invitations i
    set claimed_at = clock_timestamp()
    where i.id = v_invitation.id;

  return query select m.role, m.person_id from public.family_memberships m where m.user_id = v_uid;
end
$fn$;
revoke all on function public.claim_family_invitation() from public, anon, authenticated;
grant execute on function public.claim_family_invitation() to authenticated;

-- Members can submit proposed edits; only admins may review. Approval is
-- deliberately not a mutation of the underlying genealogy (separate workflow).
create table public.family_change_requests (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid references auth.users(id) on delete set null,
  person_id text references public.people(id) on delete restrict,
  kind text not null check (length(btrim(kind)) between 1 and 64),
  proposed_changes jsonb not null check (
    jsonb_typeof(proposed_changes) = 'object' and octet_length(proposed_changes::text) <= 32768
  ),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (length(review_note) <= 4000),
  check (
    (status = 'pending' and reviewed_at is null and reviewed_by is null and review_note is null)
    or (status in ('approved','rejected') and reviewed_at is not null)
  )
);
create index family_change_requests_requester_idx on public.family_change_requests(requested_by);
create index family_change_requests_person_idx on public.family_change_requests(person_id);
create index family_change_requests_reviewer_idx on public.family_change_requests(reviewed_by);
create index family_change_requests_pending_idx on public.family_change_requests(status, created_at);

alter table public.family_change_requests enable row level security;
revoke all on public.family_change_requests from public, anon, authenticated;
grant select on public.family_change_requests to authenticated;
grant select, insert, update, delete on public.family_change_requests to service_role;
create policy family_change_request_read on public.family_change_requests
for select to authenticated using (
  (select private.can_admin_family())
  or ((select private.can_read_family()) and requested_by = (select auth.uid()))
);

create function public.submit_family_change_request(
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
  insert into public.family_change_requests(requested_by, person_id, kind, proposed_changes)
  values ((select auth.uid()), p_person_id, btrim(p_kind), p_proposed_changes)
  returning id into v_id;
  return v_id;
end
$fn$;
revoke all on function public.submit_family_change_request(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.submit_family_change_request(text, text, jsonb) to authenticated;

create function public.review_family_change_request(
  p_request_id uuid, p_decision text, p_note text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then
    raise exception 'Invalid review decision' using errcode = '22023';
  end if;
  update public.family_change_requests r
  set status = p_decision, reviewed_by = (select auth.uid()),
      reviewed_at = clock_timestamp(), review_note = p_note
  where r.id = p_request_id and r.status = 'pending'
  returning r.id into v_id;
  if not found then
    raise exception 'No pending change request' using errcode = '22023';
  end if;
  return v_id;
end
$fn$;
revoke all on function public.review_family_change_request(uuid, text, text) from public, anon, authenticated;
grant execute on function public.review_family_change_request(uuid, text, text) to authenticated;
