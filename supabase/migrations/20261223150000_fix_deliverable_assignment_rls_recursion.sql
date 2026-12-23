create or replace function private.eligible_specialist_for_deliverable(
  target_deliverable_id uuid,
  target_specialist_id uuid,
  target_department_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    join public.deliverables d on d.id = target_deliverable_id
    join public.projects pr on pr.id = d.project_id
    where p.id = target_specialist_id
      and p.account_status = 'active'
      and ur.role_id = 'team_specialist'
      and ur.revoked_at is null
      and (ur.department_id is null or ur.department_id = target_department_id)
      and (
        ur.campus_id is null or exists (
          select 1 from public.idea_campuses ic
          where ic.idea_id = pr.idea_id and ic.campus_id = ur.campus_id
        )
      )
  );
$$;

revoke all on function private.eligible_specialist_for_deliverable(uuid, uuid, uuid) from public;
grant execute on function private.eligible_specialist_for_deliverable(uuid, uuid, uuid) to authenticated;

drop policy if exists "eligible specialists assigned by managers" on public.deliverable_contributors;
create policy "eligible specialists assigned by managers"
on public.deliverable_contributors for insert to authenticated
with check (
  assigned_by = (select auth.uid()) and
  (private.has_permission('ideas.manage') or private.has_permission('tasks.manage_department', department_id)) and
  exists (
    select 1 from public.deliverable_departments dd
    where dd.deliverable_id = deliverable_contributors.deliverable_id
      and dd.department_id = deliverable_contributors.department_id
  ) and
  private.eligible_specialist_for_deliverable(
    deliverable_contributors.deliverable_id,
    deliverable_contributors.user_id,
    deliverable_contributors.department_id
  )
);
