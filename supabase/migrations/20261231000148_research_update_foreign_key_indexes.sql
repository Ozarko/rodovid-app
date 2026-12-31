create index if not exists research_updates_applied_import_idx on public.research_updates(applied_import_id);
create index if not exists research_updates_created_by_idx on public.research_updates(created_by);
create index if not exists research_updates_reviewed_by_idx on public.research_updates(reviewed_by);
create index if not exists research_updates_submitted_by_idx on public.research_updates(submitted_by);
