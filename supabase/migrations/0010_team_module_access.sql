-- Add per-user function/module access control to profiles
alter table public.profiles
  add column if not exists module_access jsonb default null;

create or replace function public.guard_profile_privilege_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.has_role('super_admin', 'founder') then
    if new.role_id is distinct from old.role_id
       or new.organisation_id is distinct from old.organisation_id
       or new.is_active is distinct from old.is_active
       or new.email is distinct from old.email
       or new.module_access is distinct from old.module_access then
      raise exception 'Permission denied: only Super Admin or Founder may modify role, organisation, email, active status, or module access.';
    end if;
  end if;
  return new;
end;
$$;
