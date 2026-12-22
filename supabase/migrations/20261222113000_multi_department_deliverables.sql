-- A deliverable can serve several departments and can be assigned to several
-- specialists. Legacy department_id/owner_id remain as the primary assignment.
create table if not exists public.deliverable_departments (
  deliverable_id uuid not null references public.deliverables(id) on delete cascade,
  department_id uuid not null references public.departments(id),
  assigned_by uuid not null references public.profiles(id),
  assigned_at timestamptz not null default now(),
  primary key (deliverable_id, department_id)
);

create table if not exists public.deliverable_contributors (
  deliverable_id uuid not null,
  department_id uuid not null,
  user_id uuid not null references public.profiles(id),
  assigned_by uuid not null references public.profiles(id),
  assigned_at timestamptz not null default now(),
  primary key (deliverable_id, department_id, user_id),
  foreign key (deliverable_id, department_id)
    references public.deliverable_departments(deliverable_id, department_id) on delete cascade
);

create index if not exists deliverable_departments_department_idx
  on public.deliverable_departments(department_id, deliverable_id);
create index if not exists deliverable_contributors_user_idx
  on public.deliverable_contributors(user_id, deliverable_id);
create index if not exists deliverable_contributors_department_idx
  on public.deliverable_contributors(department_id, deliverable_id);

insert into public.deliverable_departments(deliverable_id, department_id, assigned_by)
select d.id, d.department_id, d.owner_id
from public.deliverables d
where d.department_id is not null and d.owner_id is not null
on conflict do nothing;

insert into public.deliverable_contributors(deliverable_id, department_id, user_id, assigned_by)
select d.id, d.department_id, d.owner_id, d.owner_id
from public.deliverables d
where d.department_id is not null and d.owner_id is not null
on conflict do nothing;

alter table public.deliverable_departments enable row level security;
alter table public.deliverable_contributors enable row level security;
grant select, insert, delete on public.deliverable_departments to authenticated;
grant select, insert, delete on public.deliverable_contributors to authenticated;

create policy "department specialists visible to project managers"
on public.user_roles for select to authenticated
using (
  role_id = 'team_specialist' and revoked_at is null and (
    private.has_permission('ideas.manage') or
    (department_id is not null and private.has_permission('tasks.manage_department', department_id))
  )
);

create policy "deliverable departments readable in assigned scope"
on public.deliverable_departments for select to authenticated
using (
  private.has_permission('ideas.manage') or
  private.has_permission('tasks.manage_department', department_id) or
  private.has_permission('deliverables.review', department_id)
);

create policy "deliverable departments assigned by managers"
on public.deliverable_departments for insert to authenticated
with check (
  assigned_by = (select auth.uid()) and
  (private.has_permission('ideas.manage') or private.has_permission('tasks.manage_department', department_id))
);

create policy "deliverable departments removed by managers"
on public.deliverable_departments for delete to authenticated
using (private.has_permission('ideas.manage') or private.has_permission('tasks.manage_department', department_id));

create policy "deliverable contributors readable by assigned parties"
on public.deliverable_contributors for select to authenticated
using (
  user_id = (select auth.uid()) or private.has_permission('ideas.manage') or
  private.has_permission('tasks.manage_department', department_id) or
  private.has_permission('deliverables.review', department_id)
);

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
  exists (
    select 1 from public.profiles p
    where p.id = deliverable_contributors.user_id and p.account_status = 'active'
  ) and
  exists (
    select 1 from public.user_roles ur
    where ur.user_id = deliverable_contributors.user_id
      and ur.role_id = 'team_specialist' and ur.revoked_at is null
      and (ur.department_id is null or ur.department_id = deliverable_contributors.department_id)
      and (ur.campus_id is null or exists (
        select 1 from public.deliverables d
        join public.projects p on p.id = d.project_id
        join public.idea_campuses ic on ic.idea_id = p.idea_id
        where d.id = deliverable_contributors.deliverable_id and ic.campus_id = ur.campus_id
      ))
  )
);

create policy "deliverable contributors removed by managers"
on public.deliverable_contributors for delete to authenticated
using (private.has_permission('ideas.manage') or private.has_permission('tasks.manage_department', department_id));

drop policy if exists "deliverables readable by assigned parties" on public.deliverables;
create policy "deliverables readable by assigned parties"
on public.deliverables for select to authenticated
using (
  owner_id = (select auth.uid()) or
  private.has_permission('ideas.manage') or
  private.has_permission('tasks.manage_department', department_id) or
  private.has_permission('deliverables.review', department_id) or
  exists (
    select 1 from public.deliverable_contributors dc
    where dc.deliverable_id = deliverables.id and dc.user_id = (select auth.uid())
  ) or
  exists (
    select 1 from public.deliverable_departments dd
    where dd.deliverable_id = deliverables.id and (
      private.has_permission('tasks.manage_department', dd.department_id) or
      private.has_permission('deliverables.review', dd.department_id)
    )
  ) or
  exists (
    select 1 from public.projects p join public.idea_campuses ic on ic.idea_id = p.idea_id
    where p.id = deliverables.project_id
      and private.has_permission('performance.record', null::uuid, ic.campus_id)
  )
);

drop policy if exists "deliverable owner or manager update" on public.deliverables;
create policy "deliverable owner or manager update"
on public.deliverables for update to authenticated
using (
  owner_id = (select auth.uid()) or private.has_permission('ideas.manage') or
  private.has_permission('tasks.manage_department', department_id) or
  exists (
    select 1 from public.deliverable_contributors dc
    where dc.deliverable_id = deliverables.id and dc.user_id = (select auth.uid())
  )
)
with check (
  owner_id = (select auth.uid()) or private.has_permission('ideas.manage') or
  private.has_permission('tasks.manage_department', department_id) or
  exists (
    select 1 from public.deliverable_contributors dc
    where dc.deliverable_id = deliverables.id and dc.user_id = (select auth.uid())
  )
);

drop policy if exists "assigned specialists submit versions" on public.deliverable_versions;
create policy "assigned specialists submit versions"
on public.deliverable_versions for insert to authenticated
with check (
  submitted_by = (select auth.uid()) and exists (
    select 1 from public.deliverable_contributors dc
    where dc.deliverable_id = deliverable_versions.deliverable_id
      and dc.user_id = (select auth.uid())
      and private.has_permission('deliverables.submit', dc.department_id)
  )
);

drop policy if exists "deliverable versions readable by assigned parties" on public.deliverable_versions;
create policy "deliverable versions readable by assigned parties"
on public.deliverable_versions for select to authenticated
using (
  exists (
    select 1 from public.deliverable_contributors dc
    where dc.deliverable_id = deliverable_versions.deliverable_id
      and (dc.user_id = (select auth.uid()) or
        private.has_permission('ideas.manage') or
        private.has_permission('tasks.manage_department', dc.department_id) or
        private.has_permission('deliverables.review', dc.department_id))
  ) or exists (
    select 1 from public.projects p join public.idea_campuses ic on ic.idea_id = p.idea_id
    join public.deliverables d on d.project_id = p.id
    where d.id = deliverable_versions.deliverable_id
      and private.has_permission('performance.record', null::uuid, ic.campus_id)
  )
);

drop policy if exists "independent reviewer creates review" on public.quality_reviews;
create policy "independent reviewer creates review"
on public.quality_reviews for insert to authenticated
with check (
  reviewer_id = (select auth.uid()) and exists (
    select 1 from public.deliverable_versions v
    join public.deliverables d on d.id = v.deliverable_id
    join public.deliverable_departments dd on dd.deliverable_id = d.id
    where v.id = quality_reviews.version_id
      and v.deliverable_id = quality_reviews.deliverable_id
      and v.submitted_by <> (select auth.uid())
      and private.has_permission('deliverables.review', dd.department_id)
  )
);

create or replace function public.create_deliverable_with_assignments(
  target_project_id uuid,
  target_title text,
  target_description text,
  target_type text,
  target_due_at timestamptz,
  assigned_department_ids uuid[],
  assigned_specialist_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  new_deliverable_id uuid;
  department_key uuid;
  specialist_key uuid;
  assignment_department_key uuid;
  assignment_specialist_key uuid;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if length(btrim(target_title)) < 2 or length(btrim(target_title)) > 180 then
    raise exception 'Deliverable title must be 2 to 180 characters';
  end if;
  if length(btrim(target_type)) < 2 or length(btrim(target_type)) > 100 then
    raise exception 'Deliverable type must be 2 to 100 characters';
  end if;
  if coalesce(cardinality(assigned_department_ids), 0) = 0 or
     coalesce(cardinality(assigned_specialist_ids), 0) = 0 then
    raise exception 'Choose at least one department and one specialist';
  end if;
  if exists (select 1 from unnest(assigned_department_ids) x where x is null) or
     exists (select 1 from unnest(assigned_specialist_ids) x where x is null) or
     cardinality(assigned_department_ids) <> (select count(distinct x) from unnest(assigned_department_ids) x) or
     cardinality(assigned_specialist_ids) <> (select count(distinct x) from unnest(assigned_specialist_ids) x) then
    raise exception 'Duplicate or invalid department and specialist selections';
  end if;
  if not exists (select 1 from public.projects p where p.id = target_project_id) then
    raise exception 'Project is unavailable';
  end if;
  if exists (
    select 1 from unnest(assigned_department_ids) dep(id)
    where not exists (select 1 from public.departments d where d.id = dep.id and d.is_active)
       or (not private.has_permission('ideas.manage') and not private.has_permission('tasks.manage_department', dep.id))
  ) then raise exception 'You cannot assign every selected department'; end if;

  foreach specialist_key in array assigned_specialist_ids loop
    if not exists (select 1 from public.profiles p where p.id = specialist_key and p.account_status = 'active') then
      raise exception 'A selected specialist is not active';
    end if;
    foreach department_key in array assigned_department_ids loop
      if not exists (
        select 1 from public.user_roles ur
        join public.projects pr on pr.id = target_project_id
        where ur.user_id = specialist_key and ur.role_id = 'team_specialist' and ur.revoked_at is null
          and (ur.department_id is null or ur.department_id = department_key)
          and (ur.campus_id is null or exists (
            select 1 from public.idea_campuses ic where ic.idea_id = pr.idea_id and ic.campus_id = ur.campus_id
          ))
      ) then
        raise exception 'Every specialist must have an active Team Specialist role in every selected department and campus';
      end if;
    end loop;
  end loop;

  insert into public.deliverables(project_id, title, description, deliverable_type, department_id, owner_id, due_at)
  values (target_project_id, btrim(target_title), nullif(btrim(target_description), ''), btrim(target_type), assigned_department_ids[1], assigned_specialist_ids[1], target_due_at)
  returning id into new_deliverable_id;

  foreach department_key in array assigned_department_ids loop
    insert into public.deliverable_departments(deliverable_id, department_id, assigned_by)
    values (new_deliverable_id, department_key, actor);
    foreach assignment_specialist_key in array assigned_specialist_ids loop
      insert into public.deliverable_contributors(deliverable_id, department_id, user_id, assigned_by)
      values (new_deliverable_id, department_key, assignment_specialist_key, actor);
    end loop;
  end loop;

  return new_deliverable_id;
end;
$$;

revoke all on function public.create_deliverable_with_assignments(uuid, text, text, text, timestamptz, uuid[], uuid[]) from public;
grant execute on function public.create_deliverable_with_assignments(uuid, text, text, text, timestamptz, uuid[], uuid[]) to authenticated;
