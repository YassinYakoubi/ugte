create or replace function private.notify_moderators_on_idea()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient record;
  submitter_name text;
begin
  insert into public.activity_logs(actor_id, action, resource_type, resource_id, metadata)
  values (new.created_by, 'idea.submitted', 'idea', new.id, jsonb_build_object('title', new.title));

  select p.display_name into submitter_name
  from public.profiles p where p.id = new.created_by;

  for recipient in
    select distinct ur.user_id
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.account_status = 'active'
    where ur.revoked_at is null
      and ur.role_id in ('super_admin', 'general_moderator', 'department_head')
      and ur.user_id <> new.created_by
  loop
    insert into public.notifications(user_id, actor_id, event_type, title, body, resource_type, resource_id)
    values (
      recipient.user_id,
      new.created_by,
      'idea.submitted',
      'Idea awaiting review: ' || new.title,
      coalesce(submitter_name, 'A member') || ' submitted “' || new.title || '”. Review the idea and decide its next workflow step.',
      'idea',
      new.id
    );
  end loop;
  return new;
end;
$$;

create or replace function private.notify_quality_reviewers_on_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient record;
  submitter_name text;
begin
  if old.status is not distinct from new.status or new.status not in ('submitted', 'in_review') then
    return new;
  end if;

  select p.display_name into submitter_name
  from public.deliverable_versions v
  join public.profiles p on p.id = v.submitted_by
  where v.deliverable_id = new.id and v.version_number = new.current_version;

  for recipient in
    select distinct ur.user_id
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.account_status = 'active'
    where ur.revoked_at is null
      and ur.user_id <> coalesce(new.owner_id, '00000000-0000-0000-0000-000000000000'::uuid)
      and (
        ur.role_id = 'quality_reviewer'
        or exists (
          select 1 from public.role_permissions rp
          where rp.role_id = ur.role_id and rp.permission_id = 'deliverables.review'
        )
      )
      and (
        ur.department_id is null
        or exists (
          select 1 from public.deliverable_departments dd
          where dd.deliverable_id = new.id and dd.department_id = ur.department_id
        )
        or (new.department_id is not null and ur.department_id = new.department_id)
      )
  loop
    insert into public.notifications(user_id, actor_id, event_type, title, body, resource_type, resource_id)
    values (
      recipient.user_id,
      new.owner_id,
      'deliverable_submitted',
      'Quality review needed: ' || new.title,
      coalesce(submitter_name, 'A specialist') || ' submitted “' || new.title || '” for quality review.',
      'deliverable',
      new.id
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists notify_quality_reviewers_on_submission on public.deliverables;
create trigger notify_quality_reviewers_on_submission
after update of status on public.deliverables
for each row execute function private.notify_quality_reviewers_on_submission();

create or replace function private.notify_deliverable_owner_on_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  deliverable_title text;
  reviewer_name text;
  recipient record;
begin
  select d.title, p.display_name into deliverable_title, reviewer_name
  from public.deliverables d
  left join public.profiles p on p.id = new.reviewer_id
  where d.id = new.deliverable_id;

  for recipient in
    select distinct linked.user_id
    from (
      select d.owner_id as user_id
      from public.deliverables d where d.id = new.deliverable_id and d.owner_id is not null
      union
      select dc.user_id
      from public.deliverable_contributors dc where dc.deliverable_id = new.deliverable_id
    ) linked
    where linked.user_id <> new.reviewer_id
  loop
    insert into public.notifications(user_id, actor_id, event_type, title, body, resource_type, resource_id)
    values (
      recipient.user_id,
      new.reviewer_id,
      'deliverable.reviewed',
      'Review ' || new.decision || ': ' || coalesce(deliverable_title, 'deliverable'),
      coalesce(reviewer_name, 'A quality reviewer') || ' ' || replace(new.decision, '_', ' ') || ' “' || coalesce(deliverable_title, 'your deliverable') || '”.' ||
        case when nullif(btrim(new.comments), '') is null then '' else ' Note: ' || btrim(new.comments) end,
      'deliverable',
      new.deliverable_id
    );
  end loop;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;
