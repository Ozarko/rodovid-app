-- Single-use self-service invitation links. Only SHA-256 hashes are persisted.
-- Edge functions are the trusted boundary; no direct browser table or RPC access.
create table public.family_invitation_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  person_id text not null references public.people(id) on delete restrict,
  role text not null check (role in ('viewer','editor')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  reserved_at timestamptz,
  reserved_email text,
  finalized_at timestamptz,
  native_invitation_id uuid unique references public.family_invitations(id) on delete restrict,
  revoked_at timestamptz,
  failed_at timestamptz,
  check (expires_at > created_at and expires_at <= created_at + interval '24 hours'),
  check ((reserved_at is null) = (reserved_email is null)),
  check (reserved_email is null or (reserved_email = lower(btrim(reserved_email)) and length(reserved_email) between 3 and 254)),
  check ((finalized_at is null) = (native_invitation_id is null)),
  check (finalized_at is null or reserved_at is not null),
  check (failed_at is null or (reserved_at is not null and finalized_at is null))
);
-- Expired/failed links must be explicitly revoked before issuing a replacement.
create unique index family_invitation_links_outstanding_person_idx
  on public.family_invitation_links(person_id) where revoked_at is null and finalized_at is null;
create unique index family_invitation_links_reserved_email_idx
  on public.family_invitation_links(reserved_email) where revoked_at is null and finalized_at is null and reserved_email is not null;
create index family_invitation_links_created_by_idx on public.family_invitation_links(created_by);
alter table public.family_invitation_links enable row level security;
revoke all on public.family_invitation_links from public, anon, authenticated;
grant select, insert, update, delete on public.family_invitation_links to service_role;

create function private.validate_family_link_creation()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
begin
  perform 1 from public.people p where p.id = new.person_id for update;
  if not found then raise exception 'Person not found' using errcode = '22023'; end if;
  if not exists (select 1 from public.family_memberships m where m.user_id = new.created_by and m.role = 'admin') then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  if exists (select 1 from public.family_memberships m where m.person_id = new.person_id)
     or exists (select 1 from public.family_invitations i where i.person_id = new.person_id and i.claimed_at is null and i.revoked_at is null) then
    raise exception 'Person already bound or invited' using errcode = '22023';
  end if;
  return new;
end
$fn$;
revoke all on function private.validate_family_link_creation() from public, anon, authenticated;
create trigger family_link_creation_guard before insert on public.family_invitation_links
for each row execute function private.validate_family_link_creation();

create function public.reserve_family_link(p_token_hash text, p_email text)
returns table(reservation_id uuid, person_id text, role text, created_by uuid, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_link public.family_invitation_links%rowtype;
  v_email text := lower(btrim(p_email));
begin
  if v_email is null or length(v_email) not between 3 and 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
    raise exception 'Invalid email' using errcode = '22023';
  end if;
  select l.* into v_link from public.family_invitation_links l
  where l.token_hash = p_token_hash for update;
  if not found or v_link.revoked_at is not null or v_link.reserved_at is not null
     or v_link.expires_at <= clock_timestamp() then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  perform 1 from public.people p where p.id = v_link.person_id for update;
  if not exists (select 1 from public.family_memberships m where m.user_id = v_link.created_by and m.role = 'admin')
     or exists (select 1 from public.family_memberships m where m.person_id = v_link.person_id)
     or exists (select 1 from public.family_invitations i where i.person_id = v_link.person_id and i.claimed_at is null and i.revoked_at is null)
     or exists (select 1 from auth.users u where lower(btrim(u.email)) = v_email)
     or v_link.expires_at <= clock_timestamp() then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  update public.family_invitation_links l set reserved_at = clock_timestamp(), reserved_email = v_email
    where l.id = v_link.id;
  return query select v_link.id, v_link.person_id, v_link.role, v_link.created_by, v_link.expires_at;
end
$fn$;
revoke all on function public.reserve_family_link(text,text) from public, anon, authenticated;
grant execute on function public.reserve_family_link(text,text) to service_role;

create function public.finalize_family_link(p_reservation_id uuid, p_auth_user_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $fn$
declare
  v_link public.family_invitation_links%rowtype;
  v_native_id uuid;
begin
  select l.* into v_link from public.family_invitation_links l
  where l.id = p_reservation_id for update;
  if not found or v_link.reserved_at is null or v_link.revoked_at is not null
     or v_link.failed_at is not null or v_link.expires_at <= clock_timestamp() then
    raise exception 'Reservation unavailable' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_auth_user_id and lower(btrim(u.email)) = v_link.reserved_email) then
    raise exception 'Reservation unavailable' using errcode = '42501';
  end if;
  if v_link.native_invitation_id is not null then
    if exists (select 1 from public.family_invitations i where i.id=v_link.native_invitation_id and i.auth_user_id=p_auth_user_id) then
      return v_link.native_invitation_id;
    end if;
    raise exception 'Reservation unavailable' using errcode = '42501';
  end if;
  perform 1 from public.people p where p.id = v_link.person_id for update;
  if not exists (select 1 from public.family_memberships m where m.user_id = v_link.created_by and m.role = 'admin')
     or exists (select 1 from public.family_memberships m where m.person_id = v_link.person_id or m.user_id = p_auth_user_id)
     or exists (select 1 from public.family_invitations i where (i.person_id = v_link.person_id or i.auth_user_id = p_auth_user_id) and i.claimed_at is null and i.revoked_at is null)
     or v_link.expires_at <= clock_timestamp() then
    raise exception 'Reservation unavailable' using errcode = '42501';
  end if;
  insert into public.family_invitations(auth_user_id,invited_email,person_id,role,created_by,created_at,expires_at)
  values(p_auth_user_id,v_link.reserved_email,v_link.person_id,v_link.role,v_link.created_by,v_link.created_at,v_link.expires_at)
  returning id into v_native_id;
  update public.family_invitation_links l set finalized_at=clock_timestamp(), native_invitation_id=v_native_id
    where l.id=v_link.id;
  return v_native_id;
end
$fn$;
revoke all on function public.finalize_family_link(uuid,uuid) from public, anon, authenticated;
grant execute on function public.finalize_family_link(uuid,uuid) to service_role;

-- An ambiguous email provider failure must not reopen the token.
create function public.fail_family_link(p_reservation_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $fn$
begin
  update public.family_invitation_links l set failed_at = coalesce(l.failed_at,clock_timestamp())
  where l.id = p_reservation_id and l.reserved_at is not null and l.finalized_at is null and l.revoked_at is null;
  return found;
end
$fn$;
revoke all on function public.fail_family_link(uuid) from public, anon, authenticated;
grant execute on function public.fail_family_link(uuid) to service_role;

-- Revoke linked native invitation in the same transaction. Once admitted,
-- the account is a member, not an outstanding invitation to revoke.
create function public.revoke_family_link(p_link_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $fn$
declare
  v_link public.family_invitation_links%rowtype;
begin
  select l.* into v_link from public.family_invitation_links l where l.id=p_link_id for update;
  if not found then return false; end if;
  if v_link.revoked_at is not null then return true; end if;
  if v_link.native_invitation_id is not null then
    update public.family_invitations i set revoked_at=coalesce(i.revoked_at,clock_timestamp())
    where i.id=v_link.native_invitation_id and i.claimed_at is null;
    if not found then return false; end if;
  end if;
  update public.family_invitation_links l set revoked_at=clock_timestamp() where l.id=p_link_id;
  return true;
end
$fn$;
revoke all on function public.revoke_family_link(uuid) from public, anon, authenticated;
grant execute on function public.revoke_family_link(uuid) to service_role;

