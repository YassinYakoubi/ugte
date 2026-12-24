create or replace function public.create_deliverable_with_department_assignments(
  target_project_id uuid,
  target_title text,
  target_description text,
  target_type text,
  target_due_at timestamptz,
  assigned_department_ids uuid[],
  assigned_specialist_department_ids uuid[],
  assigned_specialist_ids uuid[],
  target_requires_external_url boolean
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
  assignment_index integer;
  primary_owner_id uuid;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if length(btrim(target_title)) < 2 or length(btrim(target_title)) > 180 then
    raise exception 'Deliverable title must be 2 to 180 characters';
  end if;
  if length(btrim(target_type)) < 2 or length(btrim(target_type)) > 100 then
    raise exception 'Deliverable type must be 2 to 100 characters';
  end if;
  if coalesce(cardinality(assigned_department_ids), 0) = 0 or
     coalesce(cardinality(assigned_specialist_department_ids), 0) = 0 or
     cardinality(assigned_specialist_department_ids) <> cardinality(assigned_specialist_ids) then
    raise exception 'Choose a specialist for every selected department';
  end if;
  if exists (select 1 from unnest(assigned_department_ids) x where x is null) or
     exists (select 1 from unnest(assigned_specialist_department_ids) x where x is null) or
     exists (select 1 from unnest(assigned_specialist_ids) x where x is null) or
     cardinality(assigned_department_ids) <> (select count(distinct x) from unnest(assigned_department_ids) x) then
    raise exception 'Duplicate or invalid department selections';
  end if;
  if exists (
    select 1
    from unnest(assigned_specialist_department_ids, assigned_specialist_ids) as assignment(department_id, user_id)
    group by department_id, user_id
    having count(*) > 1
  ) then raise exception 'Duplicate specialist assignment'; end if;
  if exists (
    select 1
    from unnest(assigned_specialist_department_ids) assignment(department_id)
    where not (assignment.department_id = any(assigned_department_ids))
  ) then raise exception 'A specialist assignment references an unselected department'; end if;
  if exists (
    select 1
    from unnest(assigned_department_ids) selected(department_id)
    where not exists (
      select 1 from unnest(assigned_specialist_department_ids) assigned(department_id)
      where assigned.department_id = selected.department_id
    )
  ) then raise exception 'Choose at least one specialist for every selected department'; end if;
  if not exists (select 1 from public.projects p where p.id = target_project_id) then
    raise exception 'Project is unavailable';
  end if;
  if exists (
    select 1 from unnest(assigned_department_ids) selected(department_id)
    where not exists (
      select 1 from public.departments d where d.id = selected.department_id and d.is_active
    ) or (
      not private.has_permission('ideas.manage') and
      not private.has_permission('tasks.manage_department', selected.department_id)
    )
  ) then raise exception 'You cannot assign every selected department'; end if;

  for assignment_index in 1..cardinality(assigned_specialist_ids) loop
    if not exists (
      select 1 from public.profiles p
      where p.id = assigned_specialist_ids[assignment_index] and p.account_status = 'active'
    ) then raise exception 'A selected specialist is not active'; end if;
    if not exists (
      select 1
      from public.user_roles ur
      join public.projects pr on pr.id = target_project_id
      where ur.user_id = assigned_specialist_ids[assignment_index]
        and ur.role_id = 'team_specialist'
        and ur.revoked_at is null
        and (ur.department_id is null or ur.department_id = assigned_specialist_department_ids[assignment_index])
        and (ur.campus_id is null or exists (
          select 1 from public.idea_campuses ic
          where ic.idea_id = pr.idea_id and ic.campus_id = ur.campus_id
        ))
    ) then raise exception 'A selected specialist is not assigned to that department and project campus'; end if;
  end loop;

  select assigned_specialist_ids[i]
  into primary_owner_id
  from generate_subscripts(assigned_specialist_department_ids, 1) i
  where assigned_specialist_department_ids[i] = assigned_department_ids[1]
  order by i
  limit 1;

  insert into public.deliverables(
    project_id, title, description, deliverable_type, department_id, owner_id, due_at, requires_external_url
  )
  values (
    target_project_id,
    btrim(target_title),
    nullif(btrim(target_description), ''),
    btrim(target_type),
    assigned_department_ids[1],
    primary_owner_id,
    target_due_at,
    exists (
      select 1 from public.departments d
      where d.id = any(assigned_department_ids)
        and d.slug = any(array[
          'audiovisual-production',
          'graphic-design',
          'research-editorial',
          'strategy-development'
        ]::text[])
    )
  )
  returning id into new_deliverable_id;

  foreach department_key in array assigned_department_ids loop
    insert into public.deliverable_departments(deliverable_id, department_id, assigned_by)
    values (new_deliverable_id, department_key, actor);
  end loop;

  insert into public.deliverable_contributors(deliverable_id, department_id, user_id, assigned_by)
  select new_deliverable_id, assignment.department_id, assignment.user_id, actor
  from unnest(assigned_specialist_department_ids, assigned_specialist_ids) as assignment(department_id, user_id);

  return new_deliverable_id;
end;
$$;

create or replace function public.create_deliverable_with_department_assignments(
  target_project_id uuid,
  target_title text,
  target_description text,
  target_type text,
  target_due_at timestamptz,
  assigned_department_ids uuid[],
  assigned_specialist_department_ids uuid[],
  assigned_specialist_ids uuid[]
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select public.create_deliverable_with_department_assignments(
    target_project_id,
    target_title,
    target_description,
    target_type,
    target_due_at,
    assigned_department_ids,
    assigned_specialist_department_ids,
    assigned_specialist_ids,
    false
  );
$$;

revoke all on function public.create_deliverable_with_department_assignments(
  uuid, text, text, text, timestamptz, uuid[], uuid[], uuid[], boolean
) from public;
grant execute on function public.create_deliverable_with_department_assignments(
  uuid, text, text, text, timestamptz, uuid[], uuid[], uuid[], boolean
) to authenticated;
revoke all on function public.create_deliverable_with_department_assignments(
  uuid, text, text, text, timestamptz, uuid[], uuid[], uuid[]
) from public;
grant execute on function public.create_deliverable_with_department_assignments(
  uuid, text, text, text, timestamptz, uuid[], uuid[], uuid[]
) to authenticated;
