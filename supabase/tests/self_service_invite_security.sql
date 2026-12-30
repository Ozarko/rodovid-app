-- Only run against disposable local Supabase; synthetic data, rollback.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-4000-8000-000000000301','synthetic-admin-link@example.invalid',now());
insert into public.people(id,display_name) values
 ('synthetic-link-a','Synthetic A'),('synthetic-link-b','Synthetic B'),('synthetic-link-c','Synthetic C'),('synthetic-link-d','Synthetic D');
insert into public.family_memberships(user_id,role) values
 ('00000000-0000-4000-8000-000000000301','admin');
insert into public.family_invitation_links(token_hash,person_id,role,created_by,created_at,expires_at) values
 (repeat('a',64),'synthetic-link-a','viewer','00000000-0000-4000-8000-000000000301',now(),now()+interval '24 hours'),
 (repeat('b',64),'synthetic-link-b','editor','00000000-0000-4000-8000-000000000301',now()-interval '25 hours',now()-interval '1 hour'),
 (repeat('c',64),'synthetic-link-c','viewer','00000000-0000-4000-8000-000000000301',now(),now()+interval '24 hours'),
 (repeat('d',64),'synthetic-link-d','viewer','00000000-0000-4000-8000-000000000301',now(),now()+interval '24 hours');

do $grants$
begin
 if has_table_privilege('anon','public.family_invitation_links','SELECT')
    or has_table_privilege('authenticated','public.family_invitation_links','SELECT')
    or has_table_privilege('authenticated','public.family_invitation_links','INSERT')
    or has_function_privilege('authenticated','public.reserve_family_link(text,text)','EXECUTE')
    or has_function_privilege('anon','public.finalize_family_link(uuid,uuid)','EXECUTE')
    or has_function_privilege('authenticated','public.revoke_family_link(uuid)','EXECUTE')
 then raise exception 'Unsafe grant'; end if;
end
$grants$;

do $test$
declare
 v_reserved record;
 v_native uuid;
 v_failed uuid;
 v_revoked uuid;
begin
 select * into v_reserved from public.reserve_family_link(repeat('a',64),' Synthetic-Recipient@example.invalid ');
 if v_reserved.person_id is distinct from 'synthetic-link-a' or v_reserved.role is distinct from 'viewer' then
   raise exception 'Invalid reservation';
 end if;
 begin
   perform public.reserve_family_link(repeat('a',64),'another@example.invalid');
   raise exception 'Token reusable';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.reserve_family_link(repeat('b',64),'another@example.invalid');
   raise exception 'Expired link accepted';
 exception when insufficient_privilege then null;
 end;
 insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000302','synthetic-recipient@example.invalid',now()),
  ('00000000-0000-4000-8000-000000000303','synthetic-mismatch@example.invalid',now());
 begin
   perform public.finalize_family_link(v_reserved.reservation_id,'00000000-0000-4000-8000-000000000303');
   raise exception 'Mismatched account accepted';
 exception when insufficient_privilege then null;
 end;
 v_native := public.finalize_family_link(v_reserved.reservation_id,'00000000-0000-4000-8000-000000000302');
 if not exists(select 1 from public.family_invitations i where i.id=v_native
   and i.expires_at=v_reserved.expires_at and i.person_id='synthetic-link-a'
   and i.invited_email='synthetic-recipient@example.invalid' and i.role='viewer') then
   raise exception 'Finalization mismatch';
 end if;
 if public.finalize_family_link(v_reserved.reservation_id,'00000000-0000-4000-8000-000000000302') is distinct from v_native then
   raise exception 'Finalization not idempotent';
 end if;
 if public.fail_family_link(v_reserved.reservation_id) then raise exception 'Finalized link marked failed'; end if;
 if not public.revoke_family_link(v_reserved.reservation_id) then raise exception 'Revocation failed'; end if;
 if not exists(select 1 from public.family_invitations where id=v_native and revoked_at is not null) then
   raise exception 'Native invitation not revoked';
 end if;
 select reservation_id into v_failed from public.reserve_family_link(repeat('c',64),'synthetic-failure@example.invalid');
 if not public.fail_family_link(v_failed) then raise exception 'Failure not recorded'; end if;
 begin
   perform public.reserve_family_link(repeat('c',64),'different@example.invalid');
   raise exception 'Failed token reopened';
 exception when insufficient_privilege then null;
 end;
 select id into v_revoked from public.family_invitation_links where token_hash=repeat('d',64);
 if not public.revoke_family_link(v_revoked) then raise exception 'Unused token revoke failed'; end if;
 begin
   perform public.reserve_family_link(repeat('d',64),'different@example.invalid');
   raise exception 'Revoked token accepted';
 exception when insufficient_privilege then null;
 end;
end
$test$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000302',true);
do $denied$
begin
 begin
   perform public.claim_family_invitation();
   raise exception 'Revoked native invitation claimed';
 exception when insufficient_privilege then null;
 end;
end
$denied$;
reset role;
rollback;

