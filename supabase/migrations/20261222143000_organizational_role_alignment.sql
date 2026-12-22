-- Preserve stable role IDs, assignments, permissions, policies and audit rows.
update public.roles
set name = case id
      when 'general_moderator' then 'Central Coordinator'
      when 'department_head' then 'Department Coordinator'
      when 'observer' then 'Member'
      when 'team_specialist' then 'Production Specialist'
      else name
    end,
    description = case id
      when 'super_admin' then 'Exclusive platform and organization authority. Responsible for platform configuration, organizational administration, roles, permissions, and exceptional administrative operations.'
      when 'platform_developer' then 'Technical maintenance of the UGTE platform, infrastructure, and technical integrity, without automatically receiving organizational management authority.'
      when 'general_moderator' then 'Central organizational coordination, including interdepartmental collaboration, idea management, project coordination, responsibility distribution, deadlines, and publication workflow oversight.'
      when 'department_head' then 'Coordinates the members, tasks, resources, and activities of an assigned functional department. Authority must be restricted to the assigned department scope.'
      when 'campus_coordinator' then 'Coordinates members and activities within an assigned university campus. Authority must be restricted to the assigned campus scope.'
      when 'quality_reviewer' then 'Independently reviews submitted deliverables for accuracy, suitability, quality, and compliance before publication.'
      when 'team_specialist' then 'Executes assigned production work, updates assigned tasks, and submits deliverables.'
      when 'observer' then 'Default participating UGTE member who can submit ideas, comment, and access information permitted by their permissions.'
      else description
    end
where id in ('super_admin', 'platform_developer', 'general_moderator', 'department_head', 'campus_coordinator', 'quality_reviewer', 'team_specialist', 'observer');

create or replace function public.require_scope_for_scoped_coordinator_roles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.revoked_at is null and new.role_id = 'department_head' and new.department_id is null then
    raise exception 'Department Coordinator assignments require a department scope';
  end if;
  if new.revoked_at is null and new.role_id = 'campus_coordinator' and new.campus_id is null then
    raise exception 'Campus Coordinator assignments require a campus scope';
  end if;
  return new;
end;
$$;

drop trigger if exists require_scope_for_scoped_coordinator_roles on public.user_roles;
create trigger require_scope_for_scoped_coordinator_roles
before insert or update of role_id, department_id, campus_id, revoked_at on public.user_roles
for each row execute function public.require_scope_for_scoped_coordinator_roles();
