-- How fast the archive grows, and its size the way Supabase counts it: all databases of the project together.
-- Traffic, function calls and logs are still not here, because the database does not know them.

create table public.usage_days (
  day date primary key,
  database_bytes bigint not null check (database_bytes >= 0)
);
comment on table public.usage_days is 'The size of the database, at most once a day, when an administrator opens their pages.';
alter table public.usage_days enable row level security;
-- Nobody reads or writes it directly, not even an administrator: only the two functions below do.
revoke all on table public.usage_days from public, anon, authenticated;

create function private.database_bytes() returns bigint
language sql stable security definer set search_path = ''
as $fn$
  select coalesce(sum(pg_database_size(d.oid)), 0)::bigint
  from pg_database d
  where pg_has_role('pg_read_all_stats', 'USAGE') or has_database_privilege(d.oid, 'CONNECT')
$fn$;
revoke all on function private.database_bytes() from public, anon, authenticated;

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'database_bytes', private.database_bytes(),
    'database_days', (
      select coalesce(jsonb_agg(jsonb_build_object('day', u.day, 'bytes', u.database_bytes) order by u.day), '[]'::jsonb)
      from public.usage_days u
      where u.day >= (now() at time zone 'utc')::date - 120
    ),
    -- Supabase sets this for the whole database once its disk is nearly full.
    'read_only', current_setting('default_transaction_read_only')::boolean,
    -- Not every file carries its size, so those without one are counted apart and nothing is guessed.
    'buckets', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', b.id, 'files', b.files, 'bytes', b.bytes, 'unsized', b.unsized, 'month_bytes', b.month_bytes,
        'since', b.since) order by b.id), '[]'::jsonb)
      from (
        select f.bucket_id as id, count(*) as files, coalesce(sum(f.size), 0) as bytes,
          count(*) filter (where f.size is null) as unsized,
          coalesce(sum(f.size) filter (where f.created_at >= now() - interval '30 days'), 0) as month_bytes,
          min(f.created_at) as since
        from (
          select o.bucket_id, o.created_at,
            case when o.metadata ->> 'size' ~ '^[0-9]{1,15}$' then (o.metadata ->> 'size')::bigint end as size
          from storage.objects o
        ) f
        group by f.bucket_id
      ) b
    ),
    'accounts', (select count(*) from auth.users),
    'members', (select count(*) from public.family_memberships),
    -- Those who were invited and have not confirmed it yet, and those who are no longer members.
    'without_access', (
      select count(*) from auth.users u
      where not exists (select 1 from public.family_memberships m where m.user_id = u.id)
    ),
    -- Roughly: only the last time somebody signed in is kept, and a long session is not a new one.
    'signed_in_this_month', (
      select count(*) from auth.users u where u.last_sign_in_at >= date_trunc('month', now())
    ),
    'signed_in_30_days', (
      select count(*) from auth.users u where u.last_sign_in_at >= now() - interval '30 days'
    )
  );
end
$fn$;

-- Writes down today's size. A second time on the same day changes nothing.
create function public.note_usage() returns void
language plpgsql volatile security definer set search_path = ''
as $fn$
begin
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  insert into public.usage_days(day, database_bytes)
  values ((now() at time zone 'utc')::date, private.database_bytes())
  on conflict (day) do nothing;
end
$fn$;

revoke all on function public.admin_overview() from public, anon, authenticated;
revoke all on function public.note_usage() from public, anon, authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.note_usage() to authenticated;
