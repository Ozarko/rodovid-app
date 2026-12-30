-- Apply only an immutable, approved plan; independently check live and base rows.
-- Never remove or replace an older raw snapshot. A legacy import without an
-- accepted normalized baseline must be archived by trusted migration tooling first.
create function private.research_row_key(p_table text, p_row jsonb)
returns text language sql immutable set search_path = '' as $$
  select case when p_table = 'family_members' then
    case when nullif(p_row->>'family_id','') is not null
           and nullif(p_row->>'person_id','') is not null
           and nullif(p_row->>'role','') is not null
         then jsonb_build_array(p_row->>'family_id',p_row->>'person_id',p_row->>'role')::text end
    else nullif(p_row->>'id','') end
$$;
revoke all on function private.research_row_key(text,jsonb) from public, anon, authenticated;

-- Match the planner's subtree comparison: source line numbers are not facts.
create function private.research_semantic_value(p_value jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
begin
  case jsonb_typeof(p_value)
    when 'object' then return (select coalesce(jsonb_object_agg(key,private.research_semantic_value(value)),'{}'::jsonb) from jsonb_each(p_value) where key <> 'lineNumber');
    when 'array' then return (select coalesce(jsonb_agg(private.research_semantic_value(value) order by ord),'[]'::jsonb) from jsonb_array_elements(p_value) with ordinality as e(value,ord));
    else return p_value;
  end case;
end
$$;
revoke all on function private.research_semantic_value(jsonb) from public, anon, authenticated;

create function private.research_index(p_table text, p_rows jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare result jsonb; n bigint; unique_n bigint;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Invalid release array' using errcode='22023'; end if;
  select count(*),count(distinct private.research_row_key(p_table,e)),jsonb_object_agg(coalesce(private.research_row_key(p_table,e),''),e)
    into n,unique_n,result from jsonb_array_elements(p_rows) as item(e);
  if n <> unique_n then raise exception 'Duplicate or missing row key in %',p_table using errcode='22023'; end if;
  return coalesce(result,'{}'::jsonb);
end
$$;
revoke all on function private.research_index(text,jsonb) from public, anon, authenticated;

create function public.apply_research_update(p_update_id uuid,p_expected_revision integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  release public.research_updates%rowtype;
  latest_id uuid;
  new_id uuid;
  raw_rows jsonb;
  raw_hash text;
  raw_count integer;
  raw_distinct integer;
  base_projection jsonb := '{}'::jsonb;
  t text;
  fields text[];
  all_fields text[];
  key_fields text[];
  fields_sql text;
  match_sql text;
  live_rows jsonb;
  base_rows jsonb;
  candidate_rows jsonb;
  plan_rows jsonb;
  plan jsonb;
  k text;
  b jsonb;
  l jsonb;
  c jsonb;
  f text;
  before_value jsonb;
  actual_value jsonb;
  after_value jsonb;
  changes jsonb;
  change_item jsonb;
  expected_changes jsonb;
  final_row jsonb;
  typed_row jsonb;
  expected_status text;
  expected_action text;
  count_changed bigint;
  idx jsonb;
  tables constant text[] := array['people','families','sources','family_members','events','citations','media_references'];
begin
  if not (select private.can_admin_family()) then raise exception 'Administrator required' using errcode='42501'; end if;
  select * into release from public.research_updates where id=p_update_id and status='approved' and revision=p_expected_revision for update;
  if not found then raise exception 'Release is missing, changed or not approved' using errcode='40001'; end if;

  -- All canonical readers can continue; competing writers wait for transaction end.
  lock table public.genealogy_imports,public.gedcom_records,public.people,public.families,public.sources,
    public.family_members,public.events,public.citations,public.media_references in share row exclusive mode;
  select id into latest_id from public.genealogy_imports order by imported_at desc,id desc limit 1;
  if latest_id is distinct from release.base_import_id then raise exception 'Source baseline changed' using errcode='40001'; end if;
  if latest_id is not null then
    select candidate_projection into base_projection from public.research_updates
      where status='applied' and applied_import_id=latest_id;
    if not found then raise exception 'Accepted normalized baseline unavailable; archive it before applying updates' using errcode='22023'; end if;
  end if;
  if release.diff_summary ? 'issues' and jsonb_array_length(release.diff_summary->'issues') <> 0 then
    raise exception 'Unresolved release issues' using errcode='22023';
  end if;

  raw_rows := release.candidate_projection->'gedcom_records';
  if jsonb_typeof(raw_rows) is distinct from 'array' or jsonb_array_length(raw_rows)=0 then raise exception 'Raw GEDCOM snapshot required' using errcode='22023'; end if;
  select count(*),count(distinct r.import_id),min(r.import_id::text)::uuid,
         encode(sha256(convert_to(string_agg(r.raw_text,'' order by r.ordinal),'UTF8')),'hex')
    into raw_count,raw_distinct,new_id,raw_hash
    from jsonb_populate_recordset(null::public.gedcom_records,raw_rows) as r;
  if raw_distinct<>1 or new_id is null or raw_hash is distinct from release.sha256
     or exists (select 1 from jsonb_array_elements(raw_rows) with ordinality as e(value,ord)
       where to_jsonb(jsonb_populate_record(null::public.gedcom_records,e.value)) is distinct from e.value
         or e.value->>'import_id' is distinct from new_id::text
         or e.value->>'ordinal' is distinct from (ord-1)::text
         or e.value->>'raw_text' is null or e.value->>'tag' is null) then
    raise exception 'Invalid, incomplete or mismatched raw GEDCOM snapshot' using errcode='22023';
  end if;
  insert into public.genealogy_imports(id,source_name,sha256,imported_at) values(new_id,release.source_name,release.sha256,clock_timestamp());
  insert into public.gedcom_records select * from jsonb_populate_recordset(null::public.gedcom_records,raw_rows);

  foreach t in array tables loop
    -- Only these hard-coded table and column identifiers reach dynamic SQL.
    key_fields := array['id'];
    case t
      when 'people' then fields := array['display_name','sex','notes']; all_fields := key_fields || array['import_id','record_ordinal'] || fields;
      when 'families' then fields := array['notes']; all_fields := key_fields || array['import_id','record_ordinal'] || fields;
      when 'sources' then fields := array['title','author','publication','notes']; all_fields := key_fields || array['import_id','record_ordinal'] || fields;
      when 'family_members' then key_fields := array['family_id','person_id','role']; fields := array['position','gedcom_subtree']; all_fields := key_fields || fields;
      when 'events' then fields := array['person_id','family_id','kind','date_text','place','notes','gedcom_subtree']; all_fields := key_fields || fields;
      when 'citations' then fields := array['person_id','family_id','event_id','source_id','source_text','page','notes','gedcom_subtree']; all_fields := key_fields || fields;
      when 'media_references' then fields := array['person_id','family_id','event_id','source_id','original_reference','title','gedcom_subtree']; all_fields := key_fields || fields || array['object_path'];
      else raise exception 'Unsupported table';
    end case;
    select string_agg(format('%I',x),',') into fields_sql from unnest(fields) as x;
    select string_agg(format('dest.%I = src.%I',x,x),' and ') into match_sql from unnest(key_fields) as x;

    execute format('select coalesce(jsonb_agg(to_jsonb(r)),''[]''::jsonb) from public.%I r',t) into idx;
    live_rows := private.research_index(t,idx);
    base_rows := private.research_index(t,coalesce(base_projection->t,'[]'::jsonb));
    candidate_rows := private.research_index(t,release.candidate_projection->t);
    if t in ('people','families','sources') and exists(
      select 1 from public.gedcom_records r where r.import_id=new_id
        and r.tag=case t when 'people' then 'INDI' when 'families' then 'FAM' else 'SOUR' end
        and (r.xref is null or not candidate_rows ? r.xref)
    ) then raise exception 'Incomplete normalized snapshot in %',t using errcode='22023'; end if;

    -- Plan keys must exactly cover the union; normalization reconciles JSON array
    -- whitespace in the JS family_members key, not the component values.
    plan_rows := '{}'::jsonb;
    for plan in select value from jsonb_array_elements(release.proposals->t) loop
      k := plan->>'key';
      if t='family_members' then k := (k::jsonb)::text; end if;
      if k is null or plan_rows ? k then raise exception 'Invalid or duplicate proposal key in %',t using errcode='22023'; end if;
      plan_rows := plan_rows || jsonb_build_object(k,plan);
    end loop;
    if exists(select 1 from jsonb_object_keys(base_rows || live_rows || candidate_rows) as x where not plan_rows ? x)
       or exists(select 1 from jsonb_object_keys(plan_rows) as x where not (base_rows || live_rows || candidate_rows) ? x) then
      raise exception 'Incomplete release coverage in %',t using errcode='22023';
    end if;

    for k,plan in select key,value from jsonb_each(plan_rows) order by key loop
      b := coalesce(base_rows->k,'null'::jsonb);
      l := coalesce(live_rows->k,'null'::jsonb);
      c := coalesce(candidate_rows->k,'null'::jsonb);
      if plan->'base' is distinct from b or plan->'live' is distinct from l or plan->'candidate' is distinct from c then
        raise exception 'Expected baseline, live row or candidate changed in %',t using errcode='40001';
      end if;
      if jsonb_typeof(plan->'safeChanges') is distinct from 'array'
         or plan->'conflicts' is distinct from '[]'::jsonb then raise exception 'Unresolved proposal in %',t using errcode='22023'; end if;
      if c <> 'null'::jsonb then
        execute format('select to_jsonb(jsonb_populate_record(null::public.%I,$1))',t) into typed_row using c;
        if typed_row is distinct from c or exists(select 1 from jsonb_object_keys(c) as x where not x=any(all_fields)) then
          raise exception 'Candidate row has wrong fields or types in %',t using errcode='22023';
        end if;
        if t in ('people','families','sources') and (
          c->>'import_id' is distinct from new_id::text or not exists(
            select 1 from public.gedcom_records r where r.import_id=new_id and r.ordinal=(c->>'record_ordinal')::integer and r.xref=c->>'id'
              and r.tag=case t when 'people' then 'INDI' when 'families' then 'FAM' else 'SOUR' end
          )
        ) then raise exception 'Invalid candidate provenance in %',t using errcode='22023'; end if;
        if t='media_references' and c->'object_path' is distinct from 'null'::jsonb then
          raise exception 'Candidate cannot assign private media paths' using errcode='22023';
        end if;
      end if;

      expected_changes := '{}'::jsonb;
      final_row := l;
      expected_action := 'keep';
      expected_status := 'unchanged';
      if c='null'::jsonb then
        if b<>'null'::jsonb then raise exception 'Missing source row requires a resolved candidate' using errcode='22023'; end if;
        expected_status := 'manual-only';
      elsif b='null'::jsonb and l='null'::jsonb then
        expected_action := 'insert'; expected_status := 'add';
      elsif l='null'::jsonb then
        raise exception 'Missing live row requires a resolved candidate' using errcode='22023';
      else
        -- Recompute the exact three-way safe changes from accepted baseline.
        foreach f in array fields loop
          before_value := b->f;
          actual_value := l->f;
          after_value := c->f;
          if f='gedcom_subtree' then
            before_value := private.research_semantic_value(before_value);
            actual_value := private.research_semantic_value(actual_value);
            after_value := private.research_semantic_value(after_value);
          end if;
          if actual_value is not distinct from after_value or (b<>'null'::jsonb and before_value is not distinct from after_value) then continue; end if;
          if b='null'::jsonb or actual_value is distinct from before_value then raise exception 'Concurrent field conflict in %',t using errcode='22023'; end if;
          -- Derived path IDs are intentionally conservative about changing anchors.
          if f in ('person_id','family_id','event_id','source_id','kind','original_reference') and t in ('events','citations','media_references') then
            raise exception 'Derived record identity change requires a resolved candidate' using errcode='22023';
          end if;
          expected_changes := expected_changes || jsonb_build_object(f,jsonb_build_object('field',f,'before',l->f,'after',c->f));
          final_row := jsonb_set(final_row,array[f],c->f);
        end loop;
        if expected_changes<>'{}'::jsonb then expected_status := 'edit'; expected_action := 'update'; end if;
      end if;
      changes := '{}'::jsonb;
      for change_item in select value from jsonb_array_elements(plan->'safeChanges') loop
        f := change_item->>'field';
        if f is null or not f=any(fields) or changes ? f then raise exception 'Invalid safe change in %',t using errcode='22023'; end if;
        changes := changes || jsonb_build_object(f,change_item);
      end loop;
      if plan->>'action' is distinct from expected_action or plan->>'status' is distinct from expected_status or changes is distinct from expected_changes then
        raise exception 'Proposal differs from server-computed safe merge in %',t using errcode='22023';
      end if;

      if expected_action='insert' then
        execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I,$1)',t,t) using c;
      elsif expected_action='update' then
        -- Update only the safe field set, never provenance or identity fields.
        select string_agg(format('%I = src.%I',x,x),',') into fields_sql from jsonb_object_keys(expected_changes) as x;
        execute format('update public.%I dest set %s from jsonb_populate_record(null::public.%I,$1) src where %s',t,fields_sql,t,match_sql) using final_row;
        get diagnostics count_changed = row_count;
        if count_changed<>1 then raise exception 'Live row changed during apply' using errcode='40001'; end if;
      end if;
    end loop;
  end loop;

  update public.research_updates set status='applied',revision=revision+1,applied_at=clock_timestamp(),applied_import_id=new_id where id=release.id;
  return new_id;
end
$$;
revoke all on function public.apply_research_update(uuid,integer) from public,anon,authenticated;
grant execute on function public.apply_research_update(uuid,integer) to authenticated;


