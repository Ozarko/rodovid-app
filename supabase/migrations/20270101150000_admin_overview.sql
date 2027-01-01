-- What an administrator may know of the archive as a whole: how much room it takes and who comes to read it.
-- Both functions only read. Traffic and function calls are not counted here, because the database does not know them.

create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    -- Not every file carries its size, so those without one are counted apart and nothing is guessed.
    'buckets', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', b.id, 'files', b.files, 'bytes', b.bytes, 'unsized', b.unsized) order by b.id), '[]'::jsonb)
      from (
        select f.bucket_id as id, count(*) as files, coalesce(sum(f.size), 0) as bytes,
          count(*) filter (where f.size is null) as unsized
        from (
          select o.bucket_id,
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
    )
  );
end
$fn$;

create function public.admin_members()
returns table (
  user_id uuid, role text, person_id text, email text, joined_at timestamptz, last_sign_in_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if not private.can_admin_family() then
    raise exception 'Family administrator required' using errcode = '42501';
  end if;
  return query
    select m.user_id, m.role, m.person_id, u.email::text, m.created_at, u.last_sign_in_at
    from public.family_memberships m
    join auth.users u on u.id = m.user_id
    order by m.created_at, m.user_id;
end
$fn$;

revoke all on function public.admin_overview() from public, anon, authenticated;
revoke all on function public.admin_members() from public, anon, authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_members() to authenticated;
