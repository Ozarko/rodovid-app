-- Disposable local Supabase development database only; all data rolled back.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000201'), ('00000000-0000-4000-8000-000000000202');
insert into public.family_memberships(user_id, role) values
 ('00000000-0000-4000-8000-000000000201','admin'),
 ('00000000-0000-4000-8000-000000000202','viewer');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000201',true);

do $admin$
declare
  v_id uuid;
  v_conflict_id uuid;
  v_revision integer;
  candidate jsonb := '{"gedcom_records":[{"tag":"HEAD"}],"people":[],"families":[],"family_members":[],"events":[],"sources":[],"citations":[],"media_references":[]}'::jsonb;
  proposals jsonb := '{"people":[],"families":[],"family_members":[],"events":[],"sources":[],"citations":[],"media_references":[]}'::jsonb;
begin
  v_id := public.stage_research_update('synthetic.ged',repeat('a',64),null,candidate,'{"issues":[]}'::jsonb,proposals);
  v_revision := public.submit_research_update(v_id,1);
  if v_revision <> 2 then raise exception 'Incorrect submission revision'; end if;
  begin
    perform public.review_research_update(v_id,1,'approved',null);
    raise exception 'Stale revision was accepted';
  exception when serialization_failure then null;
  end;
  v_revision := public.review_research_update(v_id,2,'approved',null);
  if v_revision <> 3 or not exists(select 1 from public.research_updates where id=v_id and status='approved' and applied_at is null) then
    raise exception 'Review did not preserve unapplied status';
  end if;
  begin
    update public.research_updates set status='applied' where id=v_id;
    raise exception 'Admin direct update was accepted';
  exception when insufficient_privilege then null;
  end;
  v_conflict_id := public.stage_research_update('synthetic-conflict.ged',repeat('b',64),null,candidate,'{"issues":["conflict"]}'::jsonb,proposals);
  perform public.submit_research_update(v_conflict_id,1);
  begin
    perform public.review_research_update(v_conflict_id,2,'approved',null);
    raise exception 'Unresolved conflict was approved';
  exception when invalid_parameter_value then null;
  end;
end
$admin$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000202',true);
do $viewer$
begin
  if exists(select 1 from public.research_updates) then raise exception 'Viewer could see staging'; end if;
  begin
    perform public.stage_research_update('synthetic.ged',repeat('c',64),null,'{}','{}','{}');
    raise exception 'Viewer could stage';
  exception when insufficient_privilege then null;
  end;
end
$viewer$;

reset role;
rollback;
