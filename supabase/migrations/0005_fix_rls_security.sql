-- ============================================================================
-- Two Pencils OS — 0005_fix_rls_security.sql
-- Fixes SEC-01 (profiles privilege escalation), BUG-01 (audit_logs INSERT RLS),
-- and NULL-safe org check in next_document_number.
-- ============================================================================

-- 1. SEC-01: Prevent non-admins from modifying role_id, organisation_id, is_active, or email
create or replace function public.guard_profile_privilege_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role / postgres superuser (auth.uid() is null) may update freely
  if auth.uid() is not null and not public.has_role('super_admin', 'founder') then
    if new.role_id is distinct from old.role_id
       or new.organisation_id is distinct from old.organisation_id
       or new.is_active is distinct from old.is_active
       or new.email is distinct from old.email then
      raise exception 'Permission denied: only Super Admin or Founder may modify role, organisation, email, or active status.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_privilege_columns on public.profiles;
create trigger trg_guard_profile_privilege_columns
  before update on public.profiles
  for each row
  execute function public.guard_profile_privilege_columns();

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
  for update
  using (
    id = auth.uid()
    or (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder'))
  )
  with check (
    id = auth.uid()
    or (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder'))
  );

-- 2. BUG-01: Allow authenticated org members to insert their own audit log events
drop policy if exists "audit_logs_insert_org" on public.audit_logs;
create policy "audit_logs_insert_org" on public.audit_logs
  for insert
  with check (
    organisation_id = public.current_org_id()
    and (actor_id is null or actor_id = auth.uid())
  );

-- 3. NULL-safe organisation check in next_document_number
create or replace function public.next_document_number(
  p_org_id uuid,
  p_doc_type text,
  p_prefix text,
  p_year text default to_char(now() at time zone 'Asia/Kolkata', 'YYYY')
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next integer;
begin
  if auth.role() = 'authenticated' and p_org_id is distinct from public.current_org_id() then
    raise exception 'Access denied for organisation %', p_org_id;
  end if;

  insert into public.document_sequences (organisation_id, doc_type, fiscal_year, last_number)
  values (p_org_id, p_doc_type, p_year, 1)
  on conflict (organisation_id, doc_type, fiscal_year)
  do update set last_number = public.document_sequences.last_number + 1
  returning last_number into v_next;

  return format('%s-%s-%s', p_prefix, p_year, lpad(v_next::text, 4, '0'));
end;
$$;
