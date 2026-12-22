create or replace function private.has_permission(
  permission_key text,
  target_department uuid default null,
  target_campus uuid default null
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid())
      and ur.revoked_at is null
      and p.account_status = 'active'
      and (ur.role_id = 'super_admin' or rp.permission_id = permission_key)
      -- Coordinator grants without their required organizational scope do not
      -- confer any of that role's permissions.
      and (ur.role_id <> 'department_head' or ur.department_id is not null)
      and (ur.role_id <> 'campus_coordinator' or ur.campus_id is not null)
      and (ur.role_id = 'super_admin' or target_department is null or ur.department_id is null or ur.department_id = target_department)
      and (ur.role_id = 'super_admin' or target_campus is null or ur.campus_id is null or ur.campus_id = target_campus)
  );
$$;
