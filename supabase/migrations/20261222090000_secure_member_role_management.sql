-- Member role management uses authenticated, audited RPCs. Table policies remain
-- restrictive; the RPCs apply the moderator and organizational scope rules.
create or replace function public.organization_role_assignments()
returns table (
  user_id uuid,
  display_name text,
  account_status text,
  role_id text,
  role_name text,
  department_id uuid,
  campus_id uuid,
  granted_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  is_admin boolean;
  is_moderator boolean;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  is_admin := private.has_permission('roles.manage');
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = actor and ur.role_id = 'general_moderator' and ur.revoked_at is null
  ) into is_moderator;
  if not is_admin and not is_moderator then raise exception 'Role management permission required'; end if;

  return query
  select p.id, p.display_name, p.account_status, ur.role_id, r.name,
         ur.department_id, ur.campus_id, ur.granted_at
  from public.profiles p
  left join public.user_roles ur on ur.user_id = p.id and ur.revoked_at is null
  left join public.roles r on r.id = ur.role_id
  where is_admin or (
    p.id <> actor
    and not exists (
      select 1 from public.user_roles privileged
      where privileged.user_id = p.id and privileged.revoked_at is null
        and privileged.role_id in ('super_admin', 'general_moderator', 'moderator', 'content_moderator')
    )
    and (
      not exists (select 1 from public.user_roles scope where scope.user_id = actor
        and scope.role_id = 'general_moderator' and scope.revoked_at is null
        and (scope.department_id is not null or scope.campus_id is not null))
      or exists (
        select 1 from public.user_roles scope
        where scope.user_id = actor and scope.role_id = 'general_moderator' and scope.revoked_at is null
          and (scope.department_id is null or scope.department_id = ur.department_id)
          and (scope.campus_id is null or scope.campus_id = ur.campus_id)
      )
    )
  )
  order by p.display_name, ur.role_id;
end;
$$;

create or replace function public.manage_member_role(
  target_user_id uuid,
  target_role_id text,
  assignment_action text,
  assignment_department_id uuid default null,
  assignment_campus_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  is_admin boolean;
  is_moderator boolean;
  privileged_roles text[] := array['super_admin', 'general_moderator', 'moderator', 'content_moderator'];
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if assignment_action not in ('grant', 'revoke') then raise exception 'Invalid role operation'; end if;
  is_admin := private.has_permission('roles.manage');
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = actor and ur.role_id = 'general_moderator' and ur.revoked_at is null
  ) into is_moderator;
  if not is_admin and not is_moderator then raise exception 'Role management permission required'; end if;
  if not exists (select 1 from public.profiles p where p.id = target_user_id and p.account_status = 'active') then
    raise exception 'Target member is unavailable';
  end if;
  if not exists (select 1 from public.roles r where r.id = target_role_id) then raise exception 'Unknown role'; end if;

  if is_moderator and not is_admin then
    if target_user_id = actor then raise exception 'Moderators cannot change their own roles'; end if;
    if target_role_id = any(privileged_roles) then raise exception 'This role is reserved for administrators'; end if;
    if exists (select 1 from public.user_roles ur where ur.user_id = target_user_id
      and ur.role_id = any(privileged_roles) and ur.revoked_at is null) then
      raise exception 'This member cannot be managed by a moderator';
    end if;
    if exists (select 1 from public.user_roles scope where scope.user_id = actor
      and scope.role_id = 'general_moderator' and scope.revoked_at is null
      and (scope.department_id is not null or scope.campus_id is not null))
      and not exists (select 1 from public.user_roles scope where scope.user_id = actor
        and scope.role_id = 'general_moderator' and scope.revoked_at is null
        and (scope.department_id is null or scope.department_id = assignment_department_id)
        and (scope.campus_id is null or scope.campus_id = assignment_campus_id)) then
      raise exception 'Requested assignment is outside your organizational scope';
    end if;
  end if;

  if assignment_action = 'grant' then
    insert into public.user_roles(user_id, role_id, department_id, campus_id, granted_by)
    values (target_user_id, target_role_id, assignment_department_id, assignment_campus_id, actor)
    on conflict do nothing;
  else
    update public.user_roles ur set revoked_at = now()
    where ur.user_id = target_user_id and ur.role_id = target_role_id and ur.revoked_at is null
      and (is_admin or (
        ur.role_id <> all(privileged_roles)
        and not exists (select 1 from public.user_roles protected where protected.user_id = target_user_id
          and protected.role_id = any(privileged_roles) and protected.revoked_at is null)
        and (assignment_department_id is null or ur.department_id = assignment_department_id)
        and (assignment_campus_id is null or ur.campus_id = assignment_campus_id)
      ));
    if not found then raise exception 'No eligible assignment was changed'; end if;
  end if;
end;
$$;

revoke all on function public.organization_role_assignments() from public;
revoke all on function public.manage_member_role(uuid, text, text, uuid, uuid) from public;
grant execute on function public.organization_role_assignments() to authenticated;
grant execute on function public.manage_member_role(uuid, text, text, uuid, uuid) to authenticated;
