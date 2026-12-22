-- Department staffing consists of one active head and any number of specialists.
-- Keep the stable role IDs so existing permission links and application queries continue to work.
update public.roles
set name = case id
      when 'department_head' then 'Department Head'
      when 'team_specialist' then 'Department Specialist'
      else name
    end,
    description = case id
      when 'department_head' then 'Leads one assigned department, coordinates its specialists and work, and is accountable for that department’s output.'
      when 'team_specialist' then 'Executes work assigned within one assigned department and submits deliverables for review.'
      else description
    end
where id in ('department_head', 'team_specialist');

-- Retire unscoped legacy specialist grants: department specialists must belong to a department.
update public.user_roles
set revoked_at = now()
where role_id = 'team_specialist'
  and revoked_at is null
  and department_id is null;

-- If previous data contains multiple active heads for a department, retain the
-- earliest grant and revoke the extras before enforcing the one-head rule.
with ranked_heads as (
  select ctid,
         row_number() over (
           partition by department_id
           order by granted_at asc, user_id asc
         ) as position
  from public.user_roles
  where role_id = 'department_head'
    and revoked_at is null
    and department_id is not null
)
update public.user_roles ur
set revoked_at = now()
from ranked_heads ranked
where ur.ctid = ranked.ctid
  and ranked.position > 1;

create unique index if not exists one_active_department_head_per_department
  on public.user_roles (department_id)
  where role_id = 'department_head' and revoked_at is null;

create or replace function public.require_scope_for_scoped_coordinator_roles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.revoked_at is null and new.role_id in ('department_head', 'team_specialist') and new.department_id is null then
    raise exception 'Department Heads and Department Specialists require a department scope';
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
