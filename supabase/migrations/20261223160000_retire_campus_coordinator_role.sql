create or replace function public.require_scope_for_scoped_coordinator_roles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.revoked_at is null and new.role_id in ('general_moderator', 'platform_developer', 'quality_reviewer')
     and (new.department_id is not null or new.campus_id is not null) then
    raise exception 'This role applies across the organization and cannot have a department or campus scope';
  end if;
  if new.revoked_at is null and new.role_id = 'campus_coordinator' then
    raise exception 'Campus Coordinator is retired. Assign the organization-wide Central Coordinator role instead.';
  end if;
  if new.revoked_at is null and new.role_id in ('department_head', 'team_specialist') and new.department_id is null then
    raise exception 'Department Heads and Department Specialists require a department scope';
  end if;
  return new;
end;
$$;
