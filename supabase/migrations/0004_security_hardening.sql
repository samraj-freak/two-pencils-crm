-- ============================================================================
-- Two Pencils OS — 0004_security_hardening.sql
-- Tightens function search_path and revokes anon execution on SECURITY DEFINER helpers
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Guard next_document_number against cross-org calls from authenticated users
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
  if auth.role() = 'authenticated' and p_org_id <> public.current_org_id() then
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

-- Revoke public/anon execution on all SECURITY DEFINER helpers
revoke execute on function public.current_org_id() from public, anon;
revoke execute on function public.current_role_key() from public, anon;
revoke execute on function public.has_role(VARIADIC text[]) from public, anon;
revoke execute on function public.next_document_number(uuid, text, text, text) from public, anon;

grant execute on function public.current_org_id() to authenticated, service_role;
grant execute on function public.current_role_key() to authenticated, service_role;
grant execute on function public.has_role(VARIADIC text[]) to authenticated, service_role;
grant execute on function public.next_document_number(uuid, text, text, text) to authenticated, service_role;
