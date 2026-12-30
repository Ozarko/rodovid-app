-- Disposable local database only, with no existing imports or tree rows.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000211'), ('00000000-0000-4000-8000-000000000212');
insert into public.family_memberships(user_id,role) values
 ('00000000-0000-4000-8000-000000000211','admin'),
 ('00000000-0000-4000-8000-000000000212','viewer');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000211',true);
do $test$
declare
  first_id constant uuid := '00000000-0000-4000-8000-000000000221';
  second_id constant uuid := '00000000-0000-4000-8000-000000000222';
  empty_tables constant jsonb := '{"people":[],"families":[],"sources":[],"family_members":[],"events":[],"citations":[],"media_references":[]}';
  old_person jsonb := jsonb_build_object('id','@I1@','import_id',first_id,'record_ordinal',0,'display_name','Synthetic A','sex',null,'notes',null);
  new_person jsonb := jsonb_build_object('id','@I1@','import_id',second_id,'record_ordinal',0,'display_name','Synthetic B','sex',null,'notes',null);
  live_person jsonb;
  raw1 text := E'0 @I1@ INDI\n1 NAME Synthetic A\n';
  raw2 text := E'0 @I1@ INDI\n1 NAME Synthetic B\n';
  c jsonb;
  p jsonb;
  r jsonb;
  update_id uuid;
begin
  if exists(select 1 from public.genealogy_imports) then raise exception 'Must run on disposable empty database'; end if;
  c := empty_tables || jsonb_build_object('gedcom_records',jsonb_build_array(jsonb_build_object('import_id',first_id,'ordinal',0,'xref','@I1@','tag','INDI','raw_text',raw1)),'people',jsonb_build_array(old_person));
  r := jsonb_build_object('key','@I1@','status','add','action','insert','base',null,'live',null,'candidate',old_person,'safeChanges','[]'::jsonb,'conflicts','[]'::jsonb,'reasons','[]'::jsonb);
  p := empty_tables || jsonb_build_object('people',jsonb_build_array(r));
  update_id := public.stage_research_update('bad-hash.ged',repeat('a',64),null,c,'{"issues":[]}',p);
  perform public.submit_research_update(update_id,1);
  perform public.review_research_update(update_id,2,'approved',null);
  begin
    perform public.apply_research_update(update_id,3);
    raise exception 'Bad hash accepted';
  exception when invalid_parameter_value then null;
  end;
  if exists(select 1 from public.genealogy_imports) then raise exception 'Failed release left a partial import'; end if;

  update_id := public.stage_research_update('first.ged',encode(sha256(convert_to(raw1,'UTF8')),'hex'),null,c,'{"issues":[]}',p);
  perform public.submit_research_update(update_id,1);
  perform public.review_research_update(update_id,2,'approved',null);
  if public.apply_research_update(update_id,3)<>first_id then raise exception 'Wrong import id'; end if;
  if not exists(select 1 from public.people where id='@I1@' and display_name='Synthetic A') then raise exception 'Missing first person'; end if;
  if not exists(select 1 from public.research_updates where id=update_id and status='applied' and revision=4) then raise exception 'Apply state not recorded'; end if;

  update public.people set notes='Manual improvement' where id='@I1@';
  select to_jsonb(x) into live_person from public.people x where x.id='@I1@';
  c := empty_tables || jsonb_build_object('gedcom_records',jsonb_build_array(jsonb_build_object('import_id',second_id,'ordinal',0,'xref','@I1@','tag','INDI','raw_text',raw2)),'people',jsonb_build_array(new_person));
  r := jsonb_build_object('key','@I1@','status','edit','action','update','base',old_person,'live',live_person,'candidate',new_person,'safeChanges',jsonb_build_array(jsonb_build_object('field','display_name','before','Synthetic A','after','Synthetic B')),'conflicts','[]'::jsonb,'reasons','[]'::jsonb);
  p := empty_tables || jsonb_build_object('people',jsonb_build_array(r));
  update_id := public.stage_research_update('second.ged',encode(sha256(convert_to(raw2,'UTF8')),'hex'),first_id,c,'{"issues":[]}',p);
  perform public.submit_research_update(update_id,1);
  perform public.review_research_update(update_id,2,'approved',null);
  update public.people set notes='Concurrent change' where id='@I1@';
  begin
    perform public.apply_research_update(update_id,3);
    raise exception 'Stale live row accepted';
  exception when serialization_failure then null;
  end;
  if exists(select 1 from public.genealogy_imports where id=second_id) then raise exception 'Failed merge was not atomic'; end if;
  update public.people set notes='Manual improvement' where id='@I1@';
  if public.apply_research_update(update_id,3)<>second_id then raise exception 'Wrong second import id'; end if;
  if not exists(select 1 from public.people where id='@I1@' and display_name='Synthetic B' and notes='Manual improvement' and import_id=first_id) then
    raise exception 'Safe merge failed to preserve manual edits or provenance';
  end if;
  if (select count(*) from public.gedcom_records)<>2 then raise exception 'Prior raw snapshot lost'; end if;

  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000212',true);
  begin
    perform public.apply_research_update(update_id,4);
    raise exception 'Viewer apply accepted';
  exception when insufficient_privilege then null;
  end;
end
$test$;
reset role;
rollback;

