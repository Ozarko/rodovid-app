-- Single-family data model. Schema only: never commit an actual GEDCOM export.
-- The exact source file can be archived in private Storage; its hash and each
-- raw GEDCOM record retain provenance even when normalized data is edited.
create table public.genealogy_imports (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  sha256 text not null unique check (sha256 ~ '^[0-9a-f]{64}$'),
  original_object_path text,
  imported_at timestamptz not null default now()
);

create table public.gedcom_records (
  import_id uuid not null references public.genealogy_imports(id) on delete restrict,
  ordinal integer not null check (ordinal >= 0),
  xref text,
  tag text not null,
  raw_text text not null,
  primary key (import_id, ordinal),
  unique (import_id, xref)
);

create table public.people (
  id text primary key default gen_random_uuid()::text,
  import_id uuid,
  record_ordinal integer,
  display_name text not null,
  sex text,
  notes text,
  foreign key (import_id, record_ordinal)
    references public.gedcom_records(import_id, ordinal) match full on delete restrict
);
create index people_import_record_idx on public.people(import_id, record_ordinal);

create table public.families (
  id text primary key default gen_random_uuid()::text,
  import_id uuid,
  record_ordinal integer,
  notes text,
  foreign key (import_id, record_ordinal)
    references public.gedcom_records(import_id, ordinal) match full on delete restrict
);
create index families_import_record_idx on public.families(import_id, record_ordinal);

create table public.family_members (
  family_id text not null references public.families(id) on delete restrict,
  person_id text not null references public.people(id) on delete restrict,
  role text not null check (role in ('husband','wife','child')),
  position integer not null check (position >= 0),
  gedcom_subtree jsonb not null default '{}'::jsonb,
  primary key (family_id, role, position),
  unique (family_id, person_id, role)
);
create index family_members_person_idx on public.family_members(person_id);

create table public.sources (
  id text primary key default gen_random_uuid()::text,
  import_id uuid,
  record_ordinal integer,
  title text not null,
  author text,
  publication text,
  notes text,
  foreign key (import_id, record_ordinal)
    references public.gedcom_records(import_id, ordinal) match full on delete restrict
);
create index sources_import_record_idx on public.sources(import_id, record_ordinal);

-- GEDCOM dates may be ABT, BEF, BET/AND, calendar-specific or just a year.
-- Keep the original textual value, never invent an exact date.
create table public.events (
  id text primary key default gen_random_uuid()::text,
  person_id text references public.people(id) on delete restrict,
  family_id text references public.families(id) on delete restrict,
  kind text not null,
  date_text text,
  place text,
  notes text,
  gedcom_subtree jsonb not null default '{}'::jsonb,
  check (num_nonnulls(person_id, family_id) = 1)
);
create index events_person_idx on public.events(person_id);
create index events_family_idx on public.events(family_id);

-- A citation can reference an indexed source or an inline textual source.
-- Its subtree preserves PAGE, QUAY, DATA, TEXT and custom/unknown tags.
create table public.citations (
  id text primary key default gen_random_uuid()::text,
  person_id text references public.people(id) on delete restrict,
  family_id text references public.families(id) on delete restrict,
  event_id text references public.events(id) on delete restrict,
  source_id text references public.sources(id) on delete restrict,
  source_text text,
  page text,
  notes text,
  gedcom_subtree jsonb not null default '{}'::jsonb,
  check (num_nonnulls(person_id, family_id, event_id) = 1),
  check (num_nonnulls(source_id, source_text) = 1)
);
create index citations_person_idx on public.citations(person_id);
create index citations_family_idx on public.citations(family_id);
create index citations_event_idx on public.citations(event_id);
create index citations_source_idx on public.citations(source_id);

-- A media row links a provenance object to its subject. Actual files and
-- original exports remain in the private family-archive Storage bucket.
create table public.media_references (
  id text primary key default gen_random_uuid()::text,
  person_id text references public.people(id) on delete restrict,
  family_id text references public.families(id) on delete restrict,
  event_id text references public.events(id) on delete restrict,
  source_id text references public.sources(id) on delete restrict,
  original_reference text,
  object_path text,
  title text,
  gedcom_subtree jsonb not null default '{}'::jsonb,
  check (num_nonnulls(person_id, family_id, event_id, source_id) = 1)
);
create index media_person_idx on public.media_references(person_id);
create index media_family_idx on public.media_references(family_id);
create index media_event_idx on public.media_references(event_id);
create index media_source_idx on public.media_references(source_id);

-- Database-level authorization, independent of the UI or publishable key.
-- Restrict explicit grants as well as row policies; Supabase default grants
-- must not introduce another path for unauthenticated access.
do $policies$
declare
  t text;
begin
  foreach t in array array[
    'genealogy_imports', 'gedcom_records', 'people', 'families',
    'family_members', 'sources', 'events', 'citations', 'media_references'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format(
      'create policy family_read on public.%I for select to authenticated using ((select private.can_read_family()))',
      t
    );
    -- Import provenance is immutable to app users including family admins.
    -- Only trusted administration/import tooling can create import snapshots.
    if t not in ('genealogy_imports', 'gedcom_records') then
      execute format('grant insert, update, delete on public.%I to authenticated', t);
      execute format(
        'create policy family_write on public.%I for all to authenticated using ((select private.can_edit_family())) with check ((select private.can_edit_family()))',
        t
      );
    end if;
  end loop;
end
$policies$;
