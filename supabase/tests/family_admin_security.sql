-- Local disposable Supabase test only; all synthetic rows rolled back.
begin;

insert into auth.users(id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000201','admin@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000202','viewer@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000203','editor@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000204','expired@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000205','other@example.invalid', now()),
  ('00000000-0000-4000-8000-000000000206','revoked@example.invalid', now());
insert into public.people(id, display_name) values
  ('synthetic_admin','Synthetic admin'), ('synthetic_viewer','Synthetic viewer'),
  ('synthetic_editor','Synthetic editor'), ('synthetic_expired','Synthetic expired'),
  ('synthetic_other','Synthetic other'), ('synthetic_revoked','Synthetic revoked');
insert into public.family_memberships(user_id, role, person_id) values
  ('00000000-0000-4000-8000-000000000201','admin','synthetic_admin'),
  ('00000000-0000-4000-8000-000000000202','viewer','synthetic_viewer');
insert into public.family_invitations(auth_user_id, invited_email, person_id, role, created_by)
values
  ('00000000-0000-4000-8000-000000000203','editor@example.invalid','synthetic_editor','editor',
   '00000000-0000-4000-8000-000000000201'),
  ('00000000-0000-4000-8000-000000000205','not-other@example.invalid','synthetic_other','viewer',
   '00000000-0000-4000-8000-000000000201');
insert into public.family_invitations(auth_user_id, invited_email, person_id, role, created_by, created_at, expires_at, revoked_at)
values
  ('00000000-0000-4000-8000-000000000204','expired@example.invalid','synthetic_expired','viewer',
   '00000000-0000-4000-8000-000000000201',now()-interval '25 hours',now()-interval '1 hour',null),
  ('00000000-0000-4000-8000-000000000206','revoked@example.invalid','synthetic_revoked','viewer',
   '00000000-0000-4000-8000-000000000201',now(),now()+interval '24 hours',now());

do $grants$
begin
  if has_table_privilege('anon','public.family_invitations','SELECT') or
     has_table_privilege('anon','public.family_change_requests','SELECT') or
     has_function_privilege('anon','public.claim_family_invitation()','EXECUTE') or
     has_table_privilege('authenticated','public.family_invitations','INSERT') or
     has_table_privilege('authenticated','public.family_change_requests','UPDATE') then
    raise exception 'Unsafe grant';
  end if;
end
$grants$;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000203',true);
do $claim$
declare
  v_role text;
  v_person text;
  v_request uuid;
begin
  if exists(select 1 from public.family_invitations) then raise exception 'Non-admin listed invites'; end if;
  select c.role, c.person_id into v_role,v_person from public.claim_family_invitation() c;
  if v_role is distinct from 'editor' or v_person is distinct from 'synthetic_editor' then
    raise exception 'Incorrect membership claimed';
  end if;
  select c.role, c.person_id into v_role,v_person from public.claim_family_invitation() c;
  if v_role is distinct from 'editor' or v_person is distinct from 'synthetic_editor' then
    raise exception 'Repeat call not idempotent';
  end if;
  if not exists(select 1 from public.people where id='synthetic_editor') then raise exception 'Editor cannot read'; end if;
  begin
    insert into public.people(id,display_name) values('synthetic_editor_new','Denied');
    raise exception 'Editor directly inserted canonical person';
  exception when insufficient_privilege then null;
  end;
  update public.people set display_name='Denied' where id='synthetic_editor';
  if found then raise exception 'Editor directly updated canonical person'; end if;
  delete from public.people where id='synthetic_editor';
  if found then raise exception 'Editor directly deleted canonical person'; end if;
  v_request := public.submit_family_change_request('edit','synthetic_editor','{"evidence":"Synthetic","person":{"display_name":{"was":"Synthetic editor","to":"Proposed edit"}}}');
  if not exists(select 1 from public.family_change_requests where id=v_request and status='pending') then
    raise exception 'Editor cannot see own proposal';
  end if;
  begin
    perform public.review_family_change_request(v_request,'approved');
    raise exception 'Editor reviewed own proposal';
  exception when insufficient_privilege then null;
  end;
end
$claim$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000202',true);
do $viewer$
declare
  v_request uuid;
begin
  if exists(select 1 from public.family_change_requests) then raise exception 'Viewer read another member proposal'; end if;
  v_request := public.submit_family_change_request('edit','synthetic_viewer','{"evidence":"Synthetic","person":{"display_name":{"was":"Synthetic viewer","to":"Viewer proposal"}}}');
  if not exists(select 1 from public.family_change_requests where id=v_request and status='pending') then
    raise exception 'Viewer cannot submit own proposal';
  end if;
  update public.people set display_name='Denied' where id='synthetic_viewer';
  if found then raise exception 'Viewer directly updated canonical person'; end if;
end
$viewer$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000204',true);
do $expired$
begin
  begin
    perform public.claim_family_invitation();
    raise exception 'Expired invitation was claimed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.submit_family_change_request('edit','synthetic_expired','{"evidence":"Synthetic","person":{"display_name":{"was":"Synthetic expired","to":"Denied"}}}');
    raise exception 'Nonmember submitted proposal';
  exception when insufficient_privilege then null;
  end;
end
$expired$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000205',true);
do $wrong_email$
begin
  begin
    perform public.claim_family_invitation();
    raise exception 'Wrong email invitation was claimed';
  exception when insufficient_privilege then null;
  end;
end
$wrong_email$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000206',true);
do $revoked$
begin
  begin
    perform public.claim_family_invitation();
    raise exception 'Revoked invitation was claimed';
  exception when insufficient_privilege then null;
  end;
end
$revoked$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000201',true);
do $admin$
declare
  v_request uuid;
begin
  if not exists(select 1 from public.family_invitations where person_id='synthetic_editor' and claimed_at is not null) then
    raise exception 'Admin cannot see consumed invitation';
  end if;
  select id into v_request from public.family_change_requests
  where person_id='synthetic_editor' and status='pending';
  if v_request is null then raise exception 'Admin cannot see proposal'; end if;
  perform public.review_family_change_request(v_request,'approved','Synthetic review');
  if not exists(select 1 from public.family_change_requests where id=v_request and status='approved') then
    raise exception 'Review missing';
  end if;
  if not exists(select 1 from public.people where id='synthetic_editor' and display_name='Proposed edit') then
    raise exception 'Approved proposal was not applied';
  end if;
  update public.people set display_name='Applied separately' where id='synthetic_editor';
  if not found then raise exception 'Admin cannot edit canonical person'; end if;
  begin
    perform public.review_family_change_request(v_request,'rejected');
    raise exception 'Already reviewed proposal was reviewed twice';
  exception when invalid_parameter_value then null;
  end;
end
$admin$;

reset role;
rollback;
