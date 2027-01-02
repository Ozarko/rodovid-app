-- An administrator may be invited at once. Everybody else is still invited as a reader.
alter table public.family_invitation_links drop constraint family_invitation_links_role_check,
  add constraint family_invitation_links_role_check check (role in ('viewer','editor','admin'));
alter table public.family_invitations drop constraint family_invitations_role_check,
  add constraint family_invitations_role_check check (role in ('viewer','editor','admin'));

-- The role is still the one written down by the service, never one the guest names.
-- An invitation to be an administrator works only while the one who sent it is an administrator too.
create or replace function public.claim_family_invitation()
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

  -- Before the row itself, in the order the changes of members lock them.
  perform private.take_turn_over_members();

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

  if v_invitation.role = 'admin' and not exists (
    select 1 from public.family_memberships m where m.user_id = v_invitation.created_by and m.role = 'admin'
  ) then
    raise exception 'No active family invitation' using errcode = '42501';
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
