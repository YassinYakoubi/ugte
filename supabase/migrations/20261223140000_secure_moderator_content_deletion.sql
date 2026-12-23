create or replace function public.moderator_delete_idea(target_idea_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = actor and ur.revoked_at is null and p.account_status = 'active'
      and ur.role_id in ('super_admin', 'general_moderator', 'moderator', 'content_moderator')
  ) then raise exception 'Active moderator or Super Admin role required'; end if;

  update public.ideas set deleted_at = now()
  where id = target_idea_id and deleted_at is null;
  if not found then raise exception 'Idea not found or already deleted'; end if;
end;
$$;

create or replace function public.moderator_delete_project(target_project_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = actor and ur.revoked_at is null and p.account_status = 'active'
      and ur.role_id in ('super_admin', 'general_moderator', 'moderator', 'content_moderator')
  ) then raise exception 'Active moderator or Super Admin role required'; end if;

  delete from public.projects where id = target_project_id;
  if not found then raise exception 'Project not found'; end if;
end;
$$;

revoke all on function public.moderator_delete_idea(uuid) from public;
revoke all on function public.moderator_delete_project(uuid) from public;
grant execute on function public.moderator_delete_idea(uuid) to authenticated;
grant execute on function public.moderator_delete_project(uuid) to authenticated;
