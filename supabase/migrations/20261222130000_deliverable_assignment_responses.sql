alter table public.deliverable_contributors
  add column if not exists response_status text not null default 'pending'
    check (response_status in ('pending', 'accepted', 'rejected')),
  add column if not exists response_at timestamptz,
  add column if not exists response_note text;

-- Assignments created before this workflow were already accepted by their
-- owners, so only newly assigned specialists need to respond.
update public.deliverable_contributors
set response_status = 'accepted', response_at = coalesce(response_at, assigned_at)
where response_status = 'pending';

create policy "specialists respond to their pending assignments"
on public.deliverable_contributors for update to authenticated
using (user_id = (select auth.uid()) and response_status = 'pending')
with check (
  user_id = (select auth.uid()) and
  response_status in ('accepted', 'rejected') and response_at is not null
);

create or replace function public.respond_to_deliverable_assignment(
  target_deliverable_id uuid,
  target_decision text,
  target_response_note text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  changed_rows integer;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if target_decision not in ('accepted', 'rejected') then raise exception 'Choose accept or reject'; end if;
  if length(coalesce(target_response_note, '')) > 1000 then raise exception 'Response note must be 1,000 characters or fewer'; end if;

  update public.deliverable_contributors
  set response_status = target_decision,
      response_at = now(),
      response_note = nullif(btrim(target_response_note), '')
  where deliverable_id = target_deliverable_id
    and user_id = actor
    and response_status = 'pending';
  get diagnostics changed_rows = row_count;
  if changed_rows = 0 then raise exception 'This assignment is no longer awaiting your response'; end if;
end;
$$;

revoke all on function public.respond_to_deliverable_assignment(uuid, text, text) from public;
grant execute on function public.respond_to_deliverable_assignment(uuid, text, text) to authenticated;

create or replace function public.notify_deliverable_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  deliverable_title text;
begin
  if exists (
    select 1 from public.notifications n
    where n.user_id = new.user_id and n.resource_type = 'deliverable'
      and n.resource_id = new.deliverable_id and n.event_type = 'deliverable_assigned'
  ) then return new; end if;

  select d.title into deliverable_title
  from public.deliverables d where d.id = new.deliverable_id;
  insert into public.notifications(user_id, actor_id, event_type, title, body, resource_type, resource_id)
  values (
    new.user_id, new.assigned_by, 'deliverable_assigned',
    'New deliverable assignment',
    'You have been assigned “' || coalesce(deliverable_title, 'a deliverable') || '”. Accept or reject it from your Content projects dashboard.',
    'deliverable', new.deliverable_id
  );
  return new;
end;
$$;

drop trigger if exists notify_deliverable_assignment on public.deliverable_contributors;
create trigger notify_deliverable_assignment
after insert on public.deliverable_contributors
for each row execute function public.notify_deliverable_assignment();

create or replace function public.notify_deliverable_assignment_response()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  deliverable_title text;
  specialist_name text;
begin
  if old.response_status <> 'pending' or new.response_status not in ('accepted', 'rejected') then return new; end if;
  if exists (
    select 1 from public.deliverable_contributors dc
    where dc.deliverable_id = new.deliverable_id and dc.user_id = new.user_id
      and dc.response_status = 'pending'
  ) then return new; end if;

  select d.title, p.display_name into deliverable_title, specialist_name
  from public.deliverables d cross join public.profiles p
  where d.id = new.deliverable_id and p.id = new.user_id;
  insert into public.notifications(user_id, actor_id, event_type, title, body, resource_type, resource_id)
  values (
    new.assigned_by, new.user_id, 'deliverable_assignment_response',
    coalesce(specialist_name, 'A specialist') || ' ' || new.response_status || ' a deliverable',
    coalesce(specialist_name, 'The assigned specialist') || ' ' || new.response_status || ' “' || coalesce(deliverable_title, 'a deliverable') || '”.',
    'deliverable', new.deliverable_id
  );
  return new;
end;
$$;

drop trigger if exists notify_deliverable_assignment_response on public.deliverable_contributors;
create trigger notify_deliverable_assignment_response
after update of response_status on public.deliverable_contributors
for each row execute function public.notify_deliverable_assignment_response();

drop policy if exists "assigned specialists submit versions" on public.deliverable_versions;
create policy "accepted specialists submit versions"
on public.deliverable_versions for insert to authenticated
with check (
  submitted_by = (select auth.uid()) and exists (
    select 1 from public.deliverable_contributors dc
    where dc.deliverable_id = deliverable_versions.deliverable_id
      and dc.user_id = (select auth.uid()) and dc.response_status = 'accepted'
      and private.has_permission('deliverables.submit', dc.department_id)
  )
);
