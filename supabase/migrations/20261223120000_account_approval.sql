-- New profiles require an explicit approval before the workspace can be used.
alter table public.profiles alter column account_status set default 'pending';
alter table public.profiles drop constraint if exists profiles_account_status_check;
alter table public.profiles add constraint profiles_account_status_check
  check (account_status in ('pending', 'active', 'suspended'));

create or replace function public.force_new_profiles_pending()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.account_status := 'pending';
  return new;
end;
$$;

drop trigger if exists new_profiles_require_approval on public.profiles;
create trigger new_profiles_require_approval
before insert on public.profiles
for each row execute function public.force_new_profiles_pending();

create or replace function public.approve_member_account(target_user_id uuid)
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
  ) then raise exception 'Moderator approval permission required'; end if;
  update public.profiles set account_status = 'active'
  where id = target_user_id and account_status = 'pending';
  if not found then raise exception 'Pending account not found'; end if;
end;
$$;

revoke all on function public.approve_member_account(uuid) from public;
grant execute on function public.approve_member_account(uuid) to authenticated;
