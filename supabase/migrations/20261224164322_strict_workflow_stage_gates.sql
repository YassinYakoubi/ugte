-- Create project records as soon as a moderator starts research, so research work can be assigned before Production.
create or replace function private.create_project_on_production()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.status is distinct from new.status and new.status in ('research_and_evaluation', 'production') then
    insert into public.projects(idea_id, title, description, created_by)
    values (new.id, new.title, new.description, coalesce((select auth.uid()), new.created_by))
    on conflict (idea_id) do nothing;
  end if;
  return new;
end;
$$;

create or replace function private.enforce_idea_transition()
returns trigger language plpgsql set search_path = ''
as $$
declare
  allowed boolean := false;
  automatic_transition boolean := coalesce(current_setting('ugte.workflow_transition', true), '') = 'automatic';
begin
  if old.status is not distinct from new.status then return new; end if;
  if new.status in ('selection', 'quality_review', 'publication', 'evaluation', 'completed') and not automatic_transition then
    raise exception 'This workflow step advances automatically after its required work is complete';
  end if;
  if old.status = 'quality_review' and new.status = 'production' and not automatic_transition then
    raise exception 'A revision request returns the idea to Production automatically';
  end if;
  allowed := case old.status
    when 'submitted' then new.status in ('research_and_evaluation', 'on_hold', 'rejected', 'cancelled')
    when 'research_and_evaluation' then new.status in ('selection', 'on_hold', 'cancelled')
    when 'selection' then new.status in ('production', 'on_hold', 'rejected', 'cancelled')
    when 'production' then new.status in ('quality_review', 'on_hold', 'cancelled')
    when 'quality_review' then new.status in ('production', 'publication', 'on_hold', 'cancelled')
    when 'publication' then new.status in ('evaluation', 'on_hold', 'cancelled')
    when 'evaluation' then new.status in ('completed', 'publication', 'cancelled')
    when 'on_hold' then new.status in ('submitted', 'research_and_evaluation', 'production', 'cancelled')
    else false
  end;
  if not allowed then raise exception 'Invalid workflow transition: % -> %', old.status, new.status; end if;
  return new;
end;
$$;

create or replace function private.enforce_idea_stage_requirements()
returns trigger language plpgsql set search_path = ''
as $$
declare project_key uuid;
begin
  if old.status is not distinct from new.status then return new; end if;
  select p.id into project_key from public.projects p where p.idea_id = new.id;

  if new.status = 'selection' and old.status = 'research_and_evaluation' then
    if project_key is null or not exists (
      select 1 from public.deliverables d
      join public.deliverable_departments dd on dd.deliverable_id = d.id
      join public.departments dep on dep.id = dd.department_id and dep.slug = 'research-editorial'
      where d.project_id = project_key and d.status = 'approved'
    ) or exists (
      select 1 from public.deliverables d where d.project_id = project_key and d.status <> 'approved'
    ) then raise exception 'Research & Editorial deliverables must be approved before Selection'; end if;
  end if;
  if new.status = 'quality_review' and old.status = 'production' then
    if project_key is null or not exists(select 1 from public.deliverables where project_id = project_key) then
      raise exception 'Create at least one production deliverable before quality review';
    end if;
    if exists(select 1 from public.deliverables where project_id = project_key and status not in ('submitted', 'in_review', 'approved')) then
      raise exception 'Every production deliverable must be submitted before quality review';
    end if;
  end if;
  if old.status = 'quality_review' and new.status = 'production' and not exists (
    select 1 from public.deliverables d where d.project_id = project_key and d.status = 'revision_requested'
  ) then raise exception 'Production resumes after a quality reviewer requests a revision'; end if;
  if new.status = 'publication' and old.status = 'quality_review' then
    if project_key is null or not exists(select 1 from public.deliverables where project_id = project_key) then
      raise exception 'A project with deliverables is required before publication';
    end if;
    if exists(select 1 from public.deliverables where project_id = project_key and status <> 'approved') then
      raise exception 'Every deliverable must pass quality review before publication';
    end if;
  end if;
  if new.status = 'evaluation' and old.status = 'publication' then
    if project_key is null or not exists(select 1 from public.publications where project_id = project_key and status = 'published') then
      raise exception 'A publication must be marked published before evaluation';
    end if;
  end if;
  if new.status = 'completed' and old.status = 'evaluation' then
    if project_key is null or not exists(select 1 from public.performance_evaluations where project_id = project_key) then
      raise exception 'Record a performance evaluation before completing the project';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.guard_deliverable_creation_stage()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare idea_stage text; primary_department_slug text;
begin
  select i.status into idea_stage from public.projects p left join public.ideas i on i.id = p.idea_id where p.id = new.project_id;
  if not found then raise exception 'Project is unavailable'; end if;
  if idea_stage is null then return new; end if;
  if idea_stage not in ('research_and_evaluation', 'production') then
    raise exception 'Research & Evaluation or Production must be the current stage before creating deliverables';
  end if;
  if idea_stage = 'research_and_evaluation' then
    select d.slug into primary_department_slug from public.departments d where d.id = new.department_id;
    if primary_department_slug <> 'research-editorial' then
      raise exception 'Only Research & Editorial deliverables can be created during Research and Evaluation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_deliverable_creation_stage on public.deliverables;
create trigger guard_deliverable_creation_stage before insert on public.deliverables
for each row execute function private.guard_deliverable_creation_stage();

create or replace function private.guard_deliverable_department_stage()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare idea_stage text; department_slug text;
begin
  select i.status into idea_stage from public.deliverables d
  join public.projects p on p.id = d.project_id left join public.ideas i on i.id = p.idea_id
  where d.id = new.deliverable_id;
  select slug into department_slug from public.departments where id = new.department_id;
  if idea_stage = 'research_and_evaluation' and department_slug <> 'research-editorial' then
    raise exception 'Only Research & Editorial deliverables can be created during Research and Evaluation';
  end if;
  if idea_stage is not null and idea_stage not in ('research_and_evaluation', 'production') then
    raise exception 'Research & Evaluation or Production must be the current stage before creating deliverables';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_deliverable_department_stage on public.deliverable_departments;
create trigger guard_deliverable_department_stage before insert on public.deliverable_departments
for each row execute function private.guard_deliverable_department_stage();

create or replace function private.advance_idea_after_deliverable_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  linked_idea_id uuid; idea_stage text;
  has_research_work boolean; research_work_complete boolean;
  production_work_exists boolean; production_submitted boolean; production_approved boolean;
begin
  if old.status is not distinct from new.status then return new; end if;
  select p.idea_id, i.status into linked_idea_id, idea_stage
  from public.projects p left join public.ideas i on i.id = p.idea_id where p.id = new.project_id;
  if linked_idea_id is null then return new; end if;

  if idea_stage = 'research_and_evaluation' then
    select exists (
      select 1 from public.deliverables d
      join public.deliverable_departments dd on dd.deliverable_id = d.id
      join public.departments dep on dep.id = dd.department_id and dep.slug = 'research-editorial'
      where d.project_id = new.project_id
    ), not exists (
      select 1 from public.deliverables d where d.project_id = new.project_id and d.status <> 'approved'
    ) into has_research_work, research_work_complete;
    if has_research_work and research_work_complete then
      perform set_config('ugte.workflow_transition', 'automatic', true);
      update public.ideas set status = 'selection', workflow_reason = 'Research & Editorial deliverables approved'
      where id = linked_idea_id and status = 'research_and_evaluation';
      perform set_config('ugte.workflow_transition', '', true);
      return new;
    end if;
  end if;

  if idea_stage = 'quality_review' and new.status = 'revision_requested' then
    perform set_config('ugte.workflow_transition', 'automatic', true);
    update public.ideas set status = 'production', workflow_reason = 'Quality review requested a revision'
    where id = linked_idea_id and status = 'quality_review';
    perform set_config('ugte.workflow_transition', '', true);
    return new;
  end if;

  if idea_stage = 'production' then
    select count(*) > 0, coalesce(bool_and(d.status in ('submitted', 'in_review', 'approved')), false),
      coalesce(bool_and(d.status = 'approved'), false)
    into production_work_exists, production_submitted, production_approved
    from public.deliverables d where d.project_id = new.project_id;
    if production_work_exists and production_submitted then
      perform set_config('ugte.workflow_transition', 'automatic', true);
      update public.ideas set status = 'quality_review', workflow_reason = 'All production deliverables submitted for quality review'
      where id = linked_idea_id and status = 'production';
      if production_approved then
        update public.ideas set status = 'publication', workflow_reason = 'All deliverables passed quality review'
        where id = linked_idea_id and status = 'quality_review';
      end if;
      perform set_config('ugte.workflow_transition', '', true);
      return new;
    end if;
  elsif idea_stage = 'quality_review' then
    select count(*) > 0, coalesce(bool_and(d.status = 'approved'), false)
    into production_work_exists, production_approved
    from public.deliverables d where d.project_id = new.project_id;
    if production_work_exists and production_approved then
      perform set_config('ugte.workflow_transition', 'automatic', true);
      update public.ideas set status = 'publication', workflow_reason = 'All deliverables passed quality review'
      where id = linked_idea_id and status = 'quality_review';
      perform set_config('ugte.workflow_transition', '', true);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists advance_idea_after_deliverable_change on public.deliverables;
create trigger advance_idea_after_deliverable_change after update of status on public.deliverables
for each row execute function private.advance_idea_after_deliverable_change();

create or replace function private.guard_publication_quality_gate()
returns trigger language plpgsql set search_path = ''
as $$
declare idea_stage text;
begin
  if new.status not in ('planned', 'scheduled', 'published') then return new; end if;
  select i.status into idea_stage from public.projects p left join public.ideas i on i.id = p.idea_id where p.id = new.project_id;
  if not found then raise exception 'Project is unavailable'; end if;
  if idea_stage is not null and idea_stage <> 'publication' then
    raise exception 'The idea must complete Production and Quality Review before publication';
  end if;
  if new.deliverable_id is null or not exists (
    select 1 from public.deliverables d
    join public.quality_reviews q on q.deliverable_id = d.id and q.decision = 'approved'
    join public.deliverable_versions v on v.id = q.version_id and v.version_number = d.current_version
    where d.id = new.deliverable_id and d.project_id = new.project_id and d.status = 'approved'
  ) then raise exception 'Publication requires a linked deliverable approved at its current version'; end if;
  if exists(select 1 from public.deliverables d where d.project_id = new.project_id and d.status <> 'approved') then
    raise exception 'Every project deliverable must pass Quality Review before publication';
  end if;
  return new;
end;
$$;

create or replace function private.advance_idea_after_publication()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare linked_idea_id uuid; idea_stage text; has_pending_publications boolean; has_published_publication boolean;
begin
  if new.status not in ('published', 'cancelled') then return new; end if;
  if tg_op = 'UPDATE' and old.status is not distinct from new.status then return new; end if;
  select idea.id, idea.status into linked_idea_id, idea_stage
  from public.projects p join public.ideas idea on idea.id = p.idea_id where p.id = new.project_id;
  if linked_idea_id is null then return new; end if;
  select exists(select 1 from public.publications pending
    where pending.project_id = new.project_id and pending.id <> new.id and pending.status in ('planned', 'scheduled'))
  into has_pending_publications;
  select exists(select 1 from public.publications published
    where published.project_id = new.project_id and published.status = 'published')
  into has_published_publication;

  perform set_config('ugte.workflow_transition', 'automatic', true);
  if new.status = 'published' and idea_stage = 'production' then
    update public.ideas set status = 'quality_review', workflow_reason = 'Published work passed quality review'
    where id = linked_idea_id and status = 'production';
    update public.ideas set status = 'publication', workflow_reason = 'Publication is live'
    where id = linked_idea_id and status = 'quality_review';
  elsif new.status = 'published' and idea_stage = 'quality_review' then
    update public.ideas set status = 'publication', workflow_reason = 'Publication is live'
    where id = linked_idea_id and status = 'quality_review';
  end if;
  select idea.status into idea_stage from public.ideas idea where idea.id = linked_idea_id;
  if not has_pending_publications and has_published_publication and idea_stage = 'publication' then
    update public.ideas set status = 'evaluation', workflow_reason = 'All scheduled publications are resolved; evaluation is due'
    where id = linked_idea_id and status = 'publication';
    idea_stage := 'evaluation';
  end if;
  perform set_config('ugte.workflow_transition', '', true);

  if not has_pending_publications and has_published_publication and idea_stage = 'evaluation'
      and exists(select 1 from public.performance_evaluations e where e.project_id = new.project_id) then
    perform set_config('ugte.workflow_transition', 'automatic', true);
    update public.ideas set status = 'completed', workflow_reason = 'Publication and performance evaluation are complete'
    where id = linked_idea_id and status = 'evaluation';
    perform set_config('ugte.workflow_transition', '', true);
    update public.projects set status = 'completed', completed_at = coalesce(completed_at, now()) where id = new.project_id;
  end if;
  return new;
end;
$$;

drop trigger if exists advance_idea_after_publication on public.publications;
create trigger advance_idea_after_publication after insert or update of status on public.publications
for each row execute function private.advance_idea_after_publication();

create or replace function private.guard_performance_evaluation_stage()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if not exists(select 1 from public.publications p where p.project_id = new.project_id and p.status = 'published') then
    raise exception 'Publish an approved deliverable before recording its evaluation';
  end if;
  if exists(select 1 from public.publications p where p.project_id = new.project_id and p.status in ('planned', 'scheduled')) then
    raise exception 'Mark every scheduled publication as published before recording an evaluation';
  end if;
  if exists(select 1 from public.projects p where p.id = new.project_id and p.status = 'completed') then
    raise exception 'This project has already been evaluated and completed';
  end if;
  if exists(select 1 from public.performance_evaluations e where e.project_id = new.project_id) then
    raise exception 'This project already has a performance evaluation';
  end if;
  if exists(
    select 1 from public.projects p join public.ideas i on i.id = p.idea_id
    where p.id = new.project_id and i.status <> 'evaluation'
  ) then raise exception 'The idea has not reached the Evaluation stage yet'; end if;
  return new;
end;
$$;

drop trigger if exists guard_performance_evaluation_stage on public.performance_evaluations;
create trigger guard_performance_evaluation_stage before insert on public.performance_evaluations
for each row execute function private.guard_performance_evaluation_stage();

create or replace function private.complete_project_after_evaluation()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare linked_idea_id uuid;
begin
  select p.idea_id into linked_idea_id from public.projects p where p.id = new.project_id;
  if linked_idea_id is not null then
    perform set_config('ugte.workflow_transition', 'automatic', true);
    update public.ideas set status = 'completed', workflow_reason = 'Performance evaluation recorded; project completed'
    where id = linked_idea_id and status = 'evaluation';
    perform set_config('ugte.workflow_transition', '', true);
  end if;
  update public.projects set status = 'completed', completed_at = coalesce(completed_at, now()) where id = new.project_id;
  return new;
end;
$$;

drop trigger if exists complete_project_after_evaluation on public.performance_evaluations;
create trigger complete_project_after_evaluation after insert on public.performance_evaluations
for each row execute function private.complete_project_after_evaluation();

