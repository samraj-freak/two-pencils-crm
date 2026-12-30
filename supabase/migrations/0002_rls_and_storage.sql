-- ============================================================================
-- Two Pencils OS — 0002_rls_and_storage.sql
-- Row Level Security (RLS) policies + Private Storage Buckets
-- ============================================================================

-- Helper functions for current user context (security definer avoids recursion)
create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select organisation_id from public.profiles where id = auth.uid() and is_active = true limit 1;
$$;

create or replace function public.current_role_key()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select r.key
  from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.id = auth.uid() and p.is_active = true
  limit 1;
$$;

create or replace function public.has_role(VARIADIC role_keys text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_role_key() = any(role_keys), false);
$$;

-- Enable RLS on all tables
do $$
declare
  t text;
  tables text[] := array[
    'organisations', 'roles', 'permissions', 'role_permissions', 'profiles',
    'team_invitations', 'target_locations', 'target_industries', 'lead_sources',
    'settings', 'document_sequences', 'leads', 'lead_contacts', 'lead_scores',
    'lead_activities', 'saved_filters', 'campaigns', 'email_templates',
    'email_threads', 'email_messages', 'suppression_list', 'follow_ups',
    'meetings', 'clients', 'services', 'projects', 'tasks', 'quotations',
    'quotation_items', 'quotation_versions', 'invoices', 'invoice_items',
    'payments', 'expenses', 'documents', 'letterheads', 'website_audits',
    'market_research', 'integrations', 'automation_runs', 'webhook_events',
    'notifications', 'audit_logs', 'jarvis_messages'
  ];
begin
  foreach t in array tables loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Organisations
create policy "org_select_member" on public.organisations
  for select using (id = public.current_org_id());
create policy "org_update_admin" on public.organisations
  for update using (id = public.current_org_id() and public.has_role('super_admin', 'founder'));

-- Roles & Permissions (readable by authenticated members)
create policy "roles_select_auth" on public.roles for select using (auth.role() = 'authenticated');
create policy "permissions_select_auth" on public.permissions for select using (auth.role() = 'authenticated');
create policy "role_permissions_select_auth" on public.role_permissions for select using (auth.role() = 'authenticated');

-- Profiles
create policy "profiles_select_same_org" on public.profiles
  for select using (organisation_id = public.current_org_id() or id = auth.uid());
create policy "profiles_update_self_or_admin" on public.profiles
  for update using (
    id = auth.uid()
    or (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder'))
  );

-- Team Invitations (admin/founder only)
create policy "invitations_manage_admin" on public.team_invitations
  for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager'));

-- Reference & Settings tables
create policy "locations_select_org" on public.target_locations for select using (organisation_id = public.current_org_id());
create policy "locations_write_mgr" on public.target_locations for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));

create policy "industries_select_org" on public.target_industries for select using (organisation_id = public.current_org_id());
create policy "industries_write_mgr" on public.target_industries for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager'));

create policy "lead_sources_select_org" on public.lead_sources for select using (organisation_id = public.current_org_id());
create policy "lead_sources_write_mgr" on public.lead_sources for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager'));

create policy "settings_select_org" on public.settings for select using (organisation_id = public.current_org_id());
create policy "settings_write_admin" on public.settings for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder'));

create policy "doc_seq_admin" on public.document_sequences
  for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'accountant', 'sales_executive'));

-- Leads & Sales Tables
create policy "leads_select_org" on public.leads
  for select using (organisation_id = public.current_org_id());
create policy "leads_write_sales" on public.leads
  for insert with check (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));
create policy "leads_update_sales" on public.leads
  for update using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));
create policy "leads_delete_admin" on public.leads
  for delete using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder'));

create policy "lead_contacts_org" on public.lead_contacts for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));
create policy "lead_scores_select_org" on public.lead_scores for select using (organisation_id = public.current_org_id());
create policy "lead_scores_insert_sales" on public.lead_scores for insert with check (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));
create policy "lead_activities_select_org" on public.lead_activities for select using (organisation_id = public.current_org_id());
create policy "lead_activities_insert_org" on public.lead_activities for insert with check (organisation_id = public.current_org_id());
create policy "saved_filters_org" on public.saved_filters for all using (organisation_id = public.current_org_id() and (owner_id = auth.uid() or is_shared = true));

-- Email, Campaigns, Follow-ups, Meetings
create policy "campaigns_select_org" on public.campaigns for select using (organisation_id = public.current_org_id());
create policy "campaigns_write_sales" on public.campaigns for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));

create policy "email_templates_select_org" on public.email_templates for select using (organisation_id = public.current_org_id());
create policy "email_templates_write_sales" on public.email_templates for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));

create policy "email_threads_org" on public.email_threads for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));
create policy "email_messages_org" on public.email_messages for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));
create policy "suppression_org" on public.suppression_list for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));
create policy "follow_ups_org" on public.follow_ups for all using (organisation_id = public.current_org_id());
create policy "meetings_org" on public.meetings for all using (organisation_id = public.current_org_id());

-- Clients, Services, Projects, Tasks
create policy "clients_select_org" on public.clients for select using (organisation_id = public.current_org_id());
create policy "clients_write_mgr" on public.clients for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));

create policy "services_select_org" on public.services for select using (organisation_id = public.current_org_id());
create policy "services_write_admin" on public.services for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager'));

create policy "projects_select_org" on public.projects for select using (organisation_id = public.current_org_id());
create policy "projects_write_team" on public.projects for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'designer', 'developer'));

create policy "tasks_select_org" on public.tasks for select using (organisation_id = public.current_org_id());
create policy "tasks_write_team" on public.tasks for all using (organisation_id = public.current_org_id());

-- Confidential Financial & Quotation Tables (restricted to authorised roles)
create policy "quotations_select_auth_roles" on public.quotations
  for select using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive', 'accountant'));
create policy "quotations_write_auth_roles" on public.quotations
  for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));

create policy "quotation_items_auth" on public.quotation_items
  for all using (exists (
    select 1 from public.quotations q
    where q.id = quotation_items.quotation_id
      and q.organisation_id = public.current_org_id()
      and public.has_role('super_admin', 'founder', 'manager', 'sales_executive', 'accountant')
  ));

create policy "quotation_versions_auth" on public.quotation_versions
  for all using (exists (
    select 1 from public.quotations q
    where q.id = quotation_versions.quotation_id
      and q.organisation_id = public.current_org_id()
      and public.has_role('super_admin', 'founder', 'manager', 'sales_executive', 'accountant')
  ));

create policy "invoices_select_finance" on public.invoices
  for select using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'accountant'));
create policy "invoices_write_finance" on public.invoices
  for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'accountant'));

create policy "invoice_items_finance" on public.invoice_items
  for all using (exists (
    select 1 from public.invoices i
    where i.id = invoice_items.invoice_id
      and i.organisation_id = public.current_org_id()
      and public.has_role('super_admin', 'founder', 'manager', 'accountant')
  ));

create policy "payments_finance" on public.payments
  for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'accountant'));

create policy "expenses_finance" on public.expenses
  for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'accountant'));

-- Documents & Letterheads
create policy "documents_select_org" on public.documents for select using (organisation_id = public.current_org_id());
create policy "documents_write_org" on public.documents for all using (organisation_id = public.current_org_id());

create policy "letterheads_select_auth" on public.letterheads
  for select using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'accountant', 'sales_executive'));
create policy "letterheads_write_auth" on public.letterheads
  for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager'));

-- Website Audits & Market Intelligence
create policy "audits_select_org" on public.website_audits for select using (organisation_id = public.current_org_id());
create policy "audits_write_org" on public.website_audits for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive', 'developer'));

create policy "market_research_org" on public.market_research for all using (organisation_id = public.current_org_id());

-- Integrations, Automation, Webhooks, Notifications, Audit Logs, Jarvis
create policy "integrations_select_admin" on public.integrations
  for select using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager'));
create policy "integrations_write_admin" on public.integrations
  for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder'));

create policy "automation_runs_select_org" on public.automation_runs
  for select using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager', 'sales_executive'));
create policy "automation_runs_write_admin" on public.automation_runs
  for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder'));

create policy "webhook_events_admin" on public.webhook_events
  for all using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder'));

create policy "notifications_self" on public.notifications
  for all using (organisation_id = public.current_org_id() and (user_id = auth.uid() or user_id is null));

create policy "audit_logs_admin" on public.audit_logs
  for select using (organisation_id = public.current_org_id() and public.has_role('super_admin', 'founder', 'manager'));

create policy "jarvis_self" on public.jarvis_messages
  for all using (organisation_id = public.current_org_id() and user_id = auth.uid());

-- Private Storage Buckets
insert into storage.buckets (id, name, public)
values
  ('branding', 'branding', false),
  ('attachments', 'attachments', false),
  ('documents', 'documents', false),
  ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy "storage_read_org_members" on storage.objects
  for select using (
    bucket_id in ('branding', 'attachments', 'documents', 'receipts')
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = public.current_org_id()::text
  );

create policy "storage_write_org_members" on storage.objects
  for insert with check (
    bucket_id in ('branding', 'attachments', 'documents', 'receipts')
    and auth.role() = 'authenticated'
    and (storage.foldername(name))[1] = public.current_org_id()::text
  );

create policy "storage_delete_admin" on storage.objects
  for delete using (
    bucket_id in ('branding', 'attachments', 'documents', 'receipts')
    and public.has_role('super_admin', 'founder', 'manager')
    and (storage.foldername(name))[1] = public.current_org_id()::text
  );
