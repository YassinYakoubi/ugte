-- The directory needs display names and role scopes only; omit stable account IDs.
drop function if exists public.organization_directory();
drop function if exists private.organization_directory_data();

create function private.organization_directory_data()
returns table (
  display_name text,
  role_id text,
  role_name text,
  department_name text,
  campus_name text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return query
  select coalesce(nullif(btrim(p.display_name), ''), 'Member'),
         ur.role_id,
         r.name,
         d.name,
         c.name
  from public.profiles p
  join public.user_roles ur on ur.user_id = p.id and ur.revoked_at is null
  join public.roles r on r.id = ur.role_id
  left join public.departments d on d.id = ur.department_id
  left join public.campuses c on c.id = ur.campus_id
  where p.account_status = 'active'
  order by p.display_name, r.name;
end;
$$;

revoke all on function private.organization_directory_data() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.organization_directory_data() to authenticated;

create function public.organization_directory()
returns table (
  display_name text,
  role_id text,
  role_name text,
  department_name text,
  campus_name text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.organization_directory_data();
$$;

revoke all on function public.organization_directory() from public, anon, authenticated;
grant execute on function public.organization_directory() to authenticated;
