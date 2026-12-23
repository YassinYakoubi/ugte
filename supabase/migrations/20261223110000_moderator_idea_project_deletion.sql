-- Moderators and super admins can remove ideas and projects through RLS.
-- Ideas remain recoverable in the database through their deleted_at timestamp.
create policy "moderators soft delete ideas"
on public.ideas for update to authenticated
using (
  private.has_permission('ideas.manage') or exists (
    select 1 from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid()) and ur.revoked_at is null
      and p.account_status = 'active'
      and ur.role_id in ('super_admin', 'general_moderator', 'moderator', 'content_moderator')
  )
)
with check (
  private.has_permission('ideas.manage') or exists (
    select 1 from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid()) and ur.revoked_at is null
      and p.account_status = 'active'
      and ur.role_id in ('super_admin', 'general_moderator', 'moderator', 'content_moderator')
  )
);

create policy "moderators delete projects"
on public.projects for delete to authenticated
using (
  private.has_permission('ideas.manage') or exists (
    select 1 from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid()) and ur.revoked_at is null
      and p.account_status = 'active'
      and ur.role_id in ('super_admin', 'general_moderator', 'moderator', 'content_moderator')
  )
);
