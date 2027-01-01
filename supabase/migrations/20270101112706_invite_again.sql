-- A letter that nobody opened must not lock its address forever. Whoever never confirmed it and never joined may be invited again.
create or replace function public.reserve_family_link(p_token_hash text, p_email text)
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
     or exists (select 1 from auth.users u where lower(btrim(u.email)) = v_email and (
          u.email_confirmed_at is not null or u.last_sign_in_at is not null
          or exists (select 1 from public.family_memberships m where m.user_id = u.id)
          or exists (select 1 from public.family_invitations i where i.auth_user_id = u.id and i.claimed_at is null and i.revoked_at is null)))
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
