-- ============================================================================
-- Two Pencils OS — 0006_complete_rls_hardening.sql
-- Fixes SEC-04 (tightens overly permissive RLS policies) & SEC-09 (role_permissions)
-- ============================================================================

-- 1. SEC-04: Restrict sensitive financial/config settings & storage buckets by role
drop policy if exists "settings_select_org" on public.settings;
create policy "settings_select_authorised" on public.settings
  for select using (
    organisation_id = public.current_org_id()
    and (
      key in ('lead_scoring_rules', 'follow_up_schedule')
      or public.has_role('super_admin', 'founder', 'manager', 'accountant')
    )
  );

-- Restrict private storage reads on receipts/documents to authorised roles
drop policy if exists "storage_read_org_members" on storage.objects;
create policy "storage_read_org_members" on storage.objects
  for select using (
    auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = public.current_org_id()::text
    and (
      bucket_id in ('branding', 'attachments')
      or (bucket_id in ('documents', 'receipts') and public.has_role('super_admin', 'founder', 'manager', 'accountant', 'sales_executive'))
    )
  );

drop policy if exists "storage_write_org_members" on storage.objects;
create policy "storage_write_org_members" on storage.objects
  for insert with check (
    auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = public.current_org_id()::text
    and (
      (bucket_id = 'attachments')
      or (bucket_id = 'branding' and public.has_role('super_admin', 'founder'))
      or (bucket_id = 'documents' and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'))
      or (bucket_id = 'receipts' and public.has_role('super_admin', 'founder', 'manager', 'accountant'))
    )
  );

-- Restrict clients hard-delete to super_admin/founder; allow insert/update for manager/sales
drop policy if exists "clients_write_mgr" on public.clients;
create policy "clients_insert_mgr" on public.clients
  for insert with check (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));
create policy "clients_update_mgr" on public.clients
  for update using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));
create policy "clients_delete_admin" on public.clients
  for delete using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder'));

-- Restrict webhook_events to SELECT only for admins (inserts/updates happen via service_role)
drop policy if exists "webhook_events_admin" on public.webhook_events;
create policy "webhook_events_select_admin" on public.webhook_events
  for select using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder'));

-- Scope saved_filters writes to owner (or admin) so shared filters cannot be deleted by others
drop policy if exists "saved_filters_org" on public.saved_filters;
create policy "saved_filters_select_org" on public.saved_filters
  for select using (organisation_id = public.current_org_id() and (owner_id = auth.uid() or is_shared = true));
create policy "saved_filters_write_owner" on public.saved_filters
  for insert with check (organisation_id = public.current_org_id() and owner_id = auth.uid());
create policy "saved_filters_update_owner" on public.saved_filters
  for update using (organisation_id = public.current_org_id() and (owner_id = auth.uid() or public.has_role('super_admin', 'founder')));
create policy "saved_filters_delete_owner" on public.saved_filters
  for delete using (organisation_id = public.current_org_id() and (owner_id = auth.uid() or public.has_role('super_admin', 'founder')));

-- Scope notifications updates/deletes to user's own rows (or admin for broadcast)
drop policy if exists "notifications_self" on public.notifications;
create policy "notifications_select_self" on public.notifications
  for select using (organisation_id = public.current_org_id() and (user_id = auth.uid() or user_id is null));
create policy "notifications_update_self" on public.notifications
  for update using (organisation_id = public.current_org_id() and (user_id = auth.uid() or public.has_role('super_admin', 'founder')));
create policy "notifications_delete_self" on public.notifications
  for delete using (organisation_id = public.current_org_id() and (user_id = auth.uid() or public.has_role('super_admin', 'founder')));

-- 2. SEC-09: Seed role_permissions RBAC mapping
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on (
  r.key in ('super_admin', 'founder')
  or (r.key = 'manager' and p.key not in ('settings.manage', 'backup.export', 'email.send_toggle'))
  or (r.key = 'sales_executive' and p.key in ('dashboard.view', 'leads.read', 'leads.write', 'leads.import_export', 'email.view', 'quotations.read', 'quotations.write', 'clients.manage'))
  or (r.key = 'designer' and p.key in ('dashboard.view', 'projects.manage'))
  or (r.key = 'developer' and p.key in ('dashboard.view', 'projects.manage'))
  or (r.key = 'accountant' and p.key in ('dashboard.view', 'quotations.read', 'invoices.read', 'invoices.write', 'finance.read', 'finance.write'))
)
on conflict do nothing;
