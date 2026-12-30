-- Admin-only, append-only staging for research releases. Contains no family data.
-- A reviewed release is NOT a canonical import. Application deliberately has no
-- RPC in this migration until server-side merge/conflict checks are implemented.
create table public.research_updates (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references auth.users(id) on delete set null,
  source_name text not null check (char_length(source_name) between 1 and 255),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  base_import_id uuid references public.genealogy_imports(id) on delete restrict,
  candidate_projection jsonb not null check (jsonb_typeof(candidate_projection) = 'object'),
  diff_summary jsonb not null check (jsonb_typeof(diff_summary) = 'object'),
  proposals jsonb not null check (jsonb_typeof(proposals) = 'object'),
  status text not null default 'draft' check (status in ('draft','review','approved','rejected','applied')),
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  submitted_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  review_note text,
  applied_at timestamptz,
  applied_import_id uuid references public.genealogy_imports(id) on delete restrict,
  check (status = 'draft' or submitted_at is not null),
  check (status not in ('approved','rejected','applied') or reviewed_at is not null),
  check ((status = 'applied') = (applied_at is not null and applied_import_id is not null)),
  check (status = 'applied' or (applied_at is null and applied_import_id is null)),
  check (review_note is null or char_length(review_note) <= 4000)
);
create index research_updates_status_created_idx on public.research_updates(status, created_at desc);
create index research_updates_sha_idx on public.research_updates(sha256);
create index research_updates_base_idx on public.research_updates(base_import_id);

alter table public.research_updates enable row level security;
revoke all on public.research_updates from public, anon, authenticated;
grant select on public.research_updates to authenticated;
create policy research_updates_admin_read on public.research_updates
  for select to authenticated using ((select private.can_admin_family()));

-- Keep the raw/normalized candidate and row change plan immutable through the
-- client. Corrected candidates or resolved conflicts are staged as a new draft.
create function public.stage_research_update(
  p_source_name text,
  p_sha256 text,
  p_base_import_id uuid,
  p_candidate_projection jsonb,
  p_diff_summary jsonb,
  p_proposals jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_id uuid;
  k text;
  entry jsonb;
  normalized_tables constant text[] := array[
    'people','families','family_members','events','sources','citations','media_references'
  ];
begin
  if not (select private.can_admin_family()) then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  if p_source_name is null or char_length(btrim(p_source_name)) not between 1 and 255
     or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid release metadata' using errcode = '22023';
  end if;
  if p_candidate_projection is null or jsonb_typeof(p_candidate_projection) <> 'object'
     or p_diff_summary is null or jsonb_typeof(p_diff_summary) <> 'object'
     or p_proposals is null or jsonb_typeof(p_proposals) <> 'object' then
    raise exception 'Missing or invalid release payload' using errcode = '22023';
  end if;
  if octet_length(p_candidate_projection::text) > 16777216
     or octet_length(p_proposals::text) > 16777216
     or octet_length(p_diff_summary::text) > 262144 then
    raise exception 'Release exceeds staging limit' using errcode = '22023';
  end if;
  -- Require all candidate table arrays and the original GEDCOM records.
  foreach k in array array_append(normalized_tables, 'gedcom_records') loop
    if jsonb_typeof(p_candidate_projection -> k) is distinct from 'array' then
      raise exception 'Missing candidate table %', k using errcode = '22023';
    end if;
  end loop;
  if jsonb_array_length(p_candidate_projection -> 'gedcom_records') = 0 then
    raise exception 'Missing original GEDCOM records' using errcode = '22023';
  end if;
  foreach k in array normalized_tables loop
    if jsonb_typeof(p_proposals -> k) is distinct from 'array' then
      raise exception 'Missing proposal table %', k using errcode = '22023';
    end if;
  end loop;
  for k in select jsonb_object_keys(p_proposals) loop
    if not (k = any(normalized_tables)) then
      raise exception 'Invalid proposal table' using errcode = '22023';
    end if;
    for entry in select value from jsonb_array_elements(p_proposals -> k) loop
      if jsonb_typeof(entry) <> 'object'
         or jsonb_typeof(entry -> 'key') is distinct from 'string'
         or entry ->> 'status' is null
         or entry ->> 'action' is null
         or (entry ->> 'status') not in ('add','edit','unchanged','missing','manual-only','conflict')
         or (entry ->> 'action') not in ('insert','update','keep','review') then
        raise exception 'Invalid proposal row' using errcode = '22023';
      end if;
    end loop;
  end loop;
  if p_diff_summary ? 'issues' and jsonb_typeof(p_diff_summary -> 'issues') <> 'array' then
    raise exception 'Invalid issue list' using errcode = '22023';
  end if;

  insert into public.research_updates(
    created_by, source_name, sha256, base_import_id, candidate_projection, diff_summary, proposals
  ) values (
    (select auth.uid()), btrim(p_source_name), p_sha256, p_base_import_id,
    p_candidate_projection, p_diff_summary, p_proposals
  ) returning id into v_id;
  return v_id;
end
$fn$;
revoke all on function public.stage_research_update(text,text,uuid,jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.stage_research_update(text,text,uuid,jsonb,jsonb,jsonb) to authenticated;

create function public.submit_research_update(p_update_id uuid, p_expected_revision integer)
returns integer
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_revision integer;
begin
  if not (select private.can_admin_family()) then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  update public.research_updates
    set status = 'review', revision = revision + 1, submitted_at = now(), submitted_by = (select auth.uid())
    where id = p_update_id and status = 'draft' and revision = p_expected_revision
    returning revision into v_revision;
  if not found then
    raise exception 'Update is missing, changed or not in draft' using errcode = '40001';
  end if;
  return v_revision;
end
$fn$;
revoke all on function public.submit_research_update(uuid,integer) from public, anon, authenticated;
grant execute on function public.submit_research_update(uuid,integer) to authenticated;

-- Review only. Approval is review state, not an update of the family tree.
-- No delete action exists. Actual apply must independently re-validate each
-- expected live row, recompute provenance and commit canonical changes atomically.
create function public.review_research_update(
  p_update_id uuid, p_expected_revision integer, p_decision text, p_note text default null
) returns integer
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_row public.research_updates%rowtype;
  v_revision integer;
begin
  if not (select private.can_admin_family()) then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') or char_length(p_note) > 4000 then
    raise exception 'Invalid review' using errcode = '22023';
  end if;
  select * into v_row from public.research_updates
    where id = p_update_id and status = 'review' and revision = p_expected_revision for update;
  if not found then
    raise exception 'Update is missing, changed or not in review' using errcode = '40001';
  end if;
  if p_decision = 'approved' then
    -- Existing client-generated plans are descriptive only, not authoritative.
    -- Do not mark approval when unresolved conflicts/review rows remain.
    if (v_row.diff_summary ? 'issues' and jsonb_array_length(v_row.diff_summary -> 'issues') > 0)
       or exists (
         select 1 from jsonb_each(v_row.proposals) as t
         cross join lateral jsonb_array_elements(t.value) as item(entry)
         where item.entry ->> 'action' = 'review' or item.entry ->> 'status' = 'conflict'
       ) then
      raise exception 'Unresolved research conflicts; stage a resolved candidate' using errcode = '22023';
    end if;
  end if;
  update public.research_updates
    set status = p_decision, revision = revision + 1, reviewed_at = now(),
        reviewed_by = (select auth.uid()), review_note = p_note
    where id = v_row.id returning revision into v_revision;
  return v_revision;
end
$fn$;
revoke all on function public.review_research_update(uuid,integer,text,text) from public, anon, authenticated;
grant execute on function public.review_research_update(uuid,integer,text,text) to authenticated;
