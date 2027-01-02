-- Synthetic data only, everything is rolled back.
begin;
insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000b01','role-admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000b02','role-guest@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000b03','role-late@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000b04','role-reader@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000b05','role-former@example.invalid', now());
insert into public.people(id, display_name) values
  ('synthetic_role_guest','Synthetic guest'), ('synthetic_role_late','Synthetic late'), ('synthetic_role_reader','Synthetic reader');
insert into public.family_memberships(user_id, role) values
  ('00000000-0000-4000-8000-000000000b01','admin'), ('00000000-0000-4000-8000-000000000b05','viewer');
insert into public.family_invitations(auth_user_id, invited_email, person_id, role, created_by) values
  ('00000000-0000-4000-8000-000000000b02','role-guest@example.invalid','synthetic_role_guest','admin','00000000-0000-4000-8000-000000000b01'),
  ('00000000-0000-4000-8000-000000000b03','role-late@example.invalid','synthetic_role_late','admin','00000000-0000-4000-8000-000000000b05'),
  ('00000000-0000-4000-8000-000000000b04','role-reader@example.invalid','synthetic_role_reader','viewer','00000000-0000-4000-8000-000000000b01');

-- The whole way of a letter keeps the role that the service wrote down.
insert into auth.users(id, email) values ('00000000-0000-4000-8000-000000000b06','role-letter@example.invalid');
insert into public.people(id, display_name) values ('synthetic_role_letter','Synthetic letter'), ('synthetic_role_odd','Synthetic odd');
insert into public.family_invitation_links(token_hash, person_id, role, created_by) values
  (repeat('e',64),'synthetic_role_letter','admin','00000000-0000-4000-8000-000000000b01');
do $letter$
declare
  v_kept record;
  v_native uuid;
begin
  select * into v_kept from public.reserve_family_link(repeat('e',64),'role-letter@example.invalid');
  v_native := public.finalize_family_link(v_kept.reservation_id,'00000000-0000-4000-8000-000000000b06');
  if not exists(select 1 from public.family_invitations i where i.id = v_native and i.role = 'admin') then
    raise exception 'The letter lost its role';
  end if;
  begin
    insert into public.family_invitation_links(token_hash, person_id, role, created_by) values
      (repeat('f',64),'synthetic_role_odd','owner','00000000-0000-4000-8000-000000000b01');
    raise exception 'An unknown role was taken';
  exception when check_violation then null;
  end;
end
$letter$;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000b02',true);
do $guest$
declare
  v_role text;
begin
  select c.role into v_role from public.claim_family_invitation() c;
  if v_role is distinct from 'admin' or not (select private.can_admin_family()) then raise exception 'The invited administrator is not one'; end if;
end
$guest$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000b03',true);
do $late$
begin
  begin
    perform public.claim_family_invitation();
    raise exception 'Invited by somebody who is no administrator';
  exception when insufficient_privilege then null;
  end;
end
$late$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000b04',true);
do $reader$
declare
  v_role text;
begin
  begin
    update public.family_invitations set role = 'admin';
    raise exception 'A guest changed the invitation';
  exception when insufficient_privilege then null;
  end;
  select c.role into v_role from public.claim_family_invitation() c;
  if v_role is distinct from 'viewer' then raise exception 'A reader came in as somebody else'; end if;
  begin
    update public.family_memberships set role = 'admin' where user_id = auth.uid();
    if found then raise exception 'A reader raised their own role'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_member_role(auth.uid(), 'admin');
    raise exception 'A reader became an administrator';
  exception when insufficient_privilege then null;
  end;
end
$reader$;
reset role;
rollback;
