-- An administrator changes the role of a member, takes access away and gives it back.
-- The account itself is never deleted, and what its owner proposed stays signed.

create table public.family_former_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  person_id text references public.people(id) on delete set null,
  joined_at timestamptz not null,
  left_at timestamptz not null default now(),
  revoked_by uuid references auth.users(id) on delete set null
);
create index family_former_members_person_idx on public.family_former_members(person_id);
create index family_former_members_revoked_by_idx on public.family_former_members(revoked_by);
alter table public.family_former_members enable row level security;
-- Written only by the functions below. Administrators read it, so old proposals keep the names of their authors.
revoke all on public.family_former_members from public, anon, authenticated, service_role;
grant select on public.family_former_members to authenticated;
create policy former_members_read_admin on public.family_former_members
for select to authenticated using ((select private.can_admin_family()));

/* ---------- the archive is never left without an administrator ---------- */

-- Changes of administrators wait for each other, so two of them cannot remove one another at the same moment.
create function private.take_turn_over_members() returns void
language sql volatile set search_path = ''
as $$ select pg_advisory_xact_lock(hashtextextended('public.family_memberships', 0)) $$;

-- Holds for every way in: these functions, trusted tooling, and an account deleted in the dashboard.
create function private.keep_one_administrator() returns trigger
language plpgsql security definer set search_path = ''
as $fn$
begin
  if tg_op = 'UPDATE' then
    if new.role = 'admin' and new.user_id = old.user_id then
      return new;
    end if;
  end if;
  perform private.take_turn_over_members();
  if not exists (
    select 1 from public.family_memberships m where m.role = 'admin' and m.user_id <> old.user_id
  ) then
    raise exception 'The last administrator stays' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$fn$;
create trigger keep_one_administrator before update of role, user_id or delete on public.family_memberships
for each row when (old.role = 'admin') execute function private.keep_one_administrator();

/* ---------- changes of members ---------- */

-- Asked again after the wait: meanwhile the one who asks may have stopped being an administrator.
create function private.begin_member_change(p_user_id uuid) returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  perform private.take_turn_over_members();
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'Nobody changes their own access' using errcode = '22023';
  end if;
end
$fn$;

-- An editor can do nothing that a viewer cannot, so that role is no longer given to anybody.
create function public.set_member_role(p_user_id uuid, p_role text) returns void
language plpgsql security definer set search_path = ''
as $fn$
begin
  perform private.begin_member_change(p_user_id);
  if p_role is null or p_role not in ('admin','viewer') then
    raise exception 'Invalid role' using errcode = '22023';
  end if;
  update public.family_memberships m set role = p_role where m.user_id = p_user_id;
  if not found then
    raise exception 'No such member' using errcode = '22023';
  end if;
end
$fn$;

create function public.revoke_member(p_user_id uuid) returns void
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_member public.family_memberships%rowtype;
begin
  perform private.begin_member_change(p_user_id);
  delete from public.family_memberships m where m.user_id = p_user_id returning m.* into v_member;
  if not found then
    raise exception 'No such member' using errcode = '22023';
  end if;
  insert into public.family_former_members as f (user_id, person_id, joined_at, revoked_by)
  values (v_member.user_id, v_member.person_id, v_member.created_at, (select auth.uid()))
  on conflict (user_id) do update
    set person_id = excluded.person_id, joined_at = excluded.joined_at,
        left_at = excluded.left_at, revoked_by = excluded.revoked_by;
  -- An invitation nobody has used yet would let them straight back in.
  update public.family_invitation_links l set revoked_at = clock_timestamp()
  from public.family_invitations i
  where i.id = l.native_invitation_id and i.auth_user_id = p_user_id
    and i.claimed_at is null and i.revoked_at is null and l.revoked_at is null;
  update public.family_invitations i set revoked_at = clock_timestamp()
  where i.auth_user_id = p_user_id and i.claimed_at is null and i.revoked_at is null;
end
$fn$;

-- Everyone comes back as a reader. Returns the person in the tree, or null when that place is taken by now.
create function public.restore_member(p_user_id uuid) returns text
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_former public.family_former_members%rowtype;
begin
  perform private.begin_member_change(p_user_id);
  delete from public.family_former_members f where f.user_id = p_user_id returning f.* into v_former;
  if not found then
    raise exception 'No such former member' using errcode = '22023';
  end if;
  -- Invitations lock the person too, so the place cannot be taken in between.
  perform 1 from public.people p where p.id = v_former.person_id for update;
  if exists (select 1 from public.family_memberships m where m.person_id = v_former.person_id)
     or exists (select 1 from public.family_invitations i where i.person_id = v_former.person_id
       and i.claimed_at is null and i.revoked_at is null and i.expires_at > clock_timestamp())
     or exists (select 1 from public.family_invitation_links l where l.person_id = v_former.person_id
       and l.finalized_at is null and l.revoked_at is null and l.expires_at > clock_timestamp()) then
    v_former.person_id := null;
  end if;
  insert into public.family_memberships(user_id, role, person_id, created_at)
  values (v_former.user_id, 'viewer', v_former.person_id, v_former.joined_at);
  return v_former.person_id;
end
$fn$;

create function public.admin_former_members()
returns table (user_id uuid, person_id text, email text, left_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  return query
    select f.user_id, f.person_id, u.email::text, f.left_at
    from public.family_former_members f
    join auth.users u on u.id = f.user_id
    order by f.left_at desc, f.user_id;
end
$fn$;

do $grants$
declare
  f text;
begin
  foreach f in array array[
    'private.take_turn_over_members()', 'private.keep_one_administrator()', 'private.begin_member_change(uuid)',
    'public.set_member_role(uuid,text)', 'public.revoke_member(uuid)', 'public.restore_member(uuid)',
    'public.admin_former_members()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end
$grants$;
grant execute on function public.set_member_role(uuid,text) to authenticated;
grant execute on function public.revoke_member(uuid) to authenticated;
grant execute on function public.restore_member(uuid) to authenticated;
grant execute on function public.admin_former_members() to authenticated;
