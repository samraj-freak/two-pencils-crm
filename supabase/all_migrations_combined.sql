-- ============================================================================
-- Two Pencils OS â€” 0001_core_schema.sql
-- Complete relational PostgreSQL schema for Supabase
-- Currency: INR (stored as numeric(14,2) and integer paise helpers)
-- Timezone: Asia/Kolkata
-- ============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "citext";

-- ----------------------------------------------------------------------------
-- Utility trigger for updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Organisations, Roles, Permissions, Profiles
-- ----------------------------------------------------------------------------
create table if not exists public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  founder_name text,
  co_founder_name text,
  email text,
  phone text,
  whatsapp text,
  website text,
  design_portfolio_url text,
  web_portfolio_url text,
  address text,
  city text default 'Chennai',
  state text default 'Tamil Nadu',
  country text default 'India',
  currency text not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  date_format text not null default 'DD/MM/YYYY',
  brand_color text not null default '#FF5C35',
  logo_url text,
  stamp_url text,
  signature_url text,
  bank_name text,
  bank_account_name text,
  bank_account_number text,
  bank_ifsc text,
  bank_branch text,
  upi_id text,
  gst_enabled boolean not null default false,
  gstin text,
  default_gst_rate numeric(5,2) not null default 18.00,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key in (
    'super_admin',
    'founder',
    'manager',
    'sales_executive',
    'designer',
    'developer',
    'accountant'
  )),
  name text not null,
  description text,
  is_system boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  module text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  role_id uuid not null references public.roles(id),
  email citext not null unique,
  full_name text not null,
  designation text,
  phone text,
  whatsapp text,
  avatar_url text,
  is_active boolean not null default true,
  invited_by uuid references public.profiles(id) on delete set null,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_org on public.profiles(organisation_id);
create index if not exists idx_profiles_role on public.profiles(role_id);

-- Invite-only team invitations (no public admin accounts)
create table if not exists public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  email citext not null,
  full_name text,
  role_id uuid not null references public.roles(id),
  invited_by uuid references public.profiles(id) on delete set null,
  token_hash text not null unique,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. Reference / Config tables (Locations, Industries, Sources, Settings)
-- ----------------------------------------------------------------------------
create table if not exists public.target_locations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  country text not null default 'India',
  state text not null default 'Tamil Nadu',
  city text not null,
  priority text not null default 'primary' check (priority in ('primary', 'test', 'secondary')),
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organisation_id, country, state, city)
);

create table if not exists public.target_industries (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  name text not null,
  category text not null check (category in ('high_priority', 'secondary_priority', 'white_label')),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organisation_id, name)
);

create table if not exists public.lead_sources (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  name text not null,
  channel text not null default 'manual' check (channel in ('manual', 'excel_import', 'csv_import', 'google_sheets', 'n8n_webhook', 'chatgpt_sync', 'website', 'referral', 'social', 'api', 'other')),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organisation_id, name)
);

create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  description text,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, key)
);

create table if not exists public.document_sequences (
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  doc_type text not null,
  fiscal_year text not null,
  last_number integer not null default 0,
  primary key (organisation_id, doc_type, fiscal_year)
);

-- ----------------------------------------------------------------------------
-- 3. Leads, Contacts, Scores, Activities, Saved Filters
-- ----------------------------------------------------------------------------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_code text not null,
  business_name text not null,
  contact_person text,
  designation text,
  business_email citext,
  normalised_email text,
  phone text,
  normalised_phone text,
  whatsapp text,
  website text,
  normalised_domain text,
  instagram text,
  linkedin text,
  gbp_link text,
  industry text,
  industry_tier text check (industry_tier in ('high_priority', 'secondary_priority', 'white_label', 'other')),
  country text default 'India',
  state text default 'Tamil Nadu',
  city text,
  area text,
  source_id uuid references public.lead_sources(id) on delete set null,
  lead_source text,
  source_url text,
  research_date date,
  opportunities text[] not null default '{}',
  opportunity_evidence jsonb not null default '[]'::jsonb,
  service_requirement text,
  estimated_value numeric(14,2) not null default 0,
  lead_score integer not null default 0 check (lead_score >= 0 and lead_score <= 100),
  score_tier text not null default 'low_priority' check (score_tier in ('hot', 'warm', 'potential', 'low_priority')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null default 'new_lead' check (status in (
    'new_lead',
    'qualified',
    'contacted',
    'follow_up',
    'replied',
    'interested',
    'meeting_scheduled',
    'proposal_sent',
    'negotiation',
    'won',
    'lost'
  )),
  is_white_label boolean not null default false,
  assigned_to uuid references public.profiles(id) on delete set null,
  first_contacted_at timestamptz,
  last_contacted_at timestamptz,
  next_follow_up_at timestamptz,
  notes text,
  tags text[] not null default '{}',
  email_verification_status text not null default 'unverified' check (email_verification_status in ('unverified', 'verified', 'invalid', 'risky', 'catch_all')),
  do_not_contact boolean not null default false,
  lost_reason text,
  lost_competitor text,
  reconnect_date date,
  data_origin text not null default 'manual' check (data_origin in ('manual', 'imported', 'webhook', 'gmail_sync', 'sheets_sync')),
  custom_fields jsonb not null default '{}'::jsonb,
  merged_into_id uuid references public.leads(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, lead_code)
);

create index if not exists idx_leads_org_status on public.leads(organisation_id, status) where deleted_at is null;
create index if not exists idx_leads_norm_email on public.leads(organisation_id, normalised_email) where normalised_email is not null and deleted_at is null;
create index if not exists idx_leads_norm_phone on public.leads(organisation_id, normalised_phone) where normalised_phone is not null and deleted_at is null;
create index if not exists idx_leads_norm_domain on public.leads(organisation_id, normalised_domain) where normalised_domain is not null and deleted_at is null;
create index if not exists idx_leads_city_industry on public.leads(organisation_id, city, industry) where deleted_at is null;
create index if not exists idx_leads_followup on public.leads(organisation_id, next_follow_up_at) where deleted_at is null;
create index if not exists idx_leads_assigned on public.leads(assigned_to) where deleted_at is null;

create table if not exists public.lead_contacts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  full_name text not null,
  designation text,
  email citext,
  phone text,
  whatsapp text,
  linkedin text,
  is_primary boolean not null default false,
  is_decision_maker boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lead_contacts_lead on public.lead_contacts(lead_id);

create table if not exists public.lead_scores (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  total_score integer not null check (total_score >= 0 and total_score <= 100),
  tier text not null check (tier in ('hot', 'warm', 'potential', 'low_priority')),
  breakdown jsonb not null default '[]'::jsonb,
  rules_snapshot jsonb not null default '{}'::jsonb,
  calculated_at timestamptz not null default now()
);

create index if not exists idx_lead_scores_lead on public.lead_scores(lead_id, calculated_at desc);

create table if not exists public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  activity_type text not null check (activity_type in (
    'created', 'updated', 'status_change', 'note', 'email_sent', 'email_replied',
    'email_bounced', 'follow_up_created', 'follow_up_completed', 'meeting_booked',
    'call', 'whatsapp', 'quotation_created', 'quotation_sent', 'quotation_accepted',
    'invoice_created', 'score_updated', 'merged', 'archived', 'restored', 'imported', 'webhook'
  )),
  title text not null,
  description text,
  source_badge text not null default 'manual' check (source_badge in ('manual', 'gmail_confirmed', 'imported', 'webhook_reported', 'system')),
  metadata jsonb not null default '{}'::jsonb,
  performed_by uuid references public.profiles(id) on delete set null,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_lead_activities_lead on public.lead_activities(lead_id, occurred_at desc);

create table if not exists public.saved_filters (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  owner_id uuid references public.profiles(id) on delete cascade,
  module text not null default 'leads',
  name text not null,
  filter_config jsonb not null default '{}'::jsonb,
  is_shared boolean not null default false,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. Campaigns, Email Templates, Threads, Messages, Suppression, Follow-ups, Meetings
-- ----------------------------------------------------------------------------
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  name text not null,
  campaign_type text not null check (campaign_type in ('direct_cold', 'white_label', 'follow_up', 're_engagement')),
  status text not null default 'tracking_only' check (status in ('draft', 'tracking_only', 'active', 'paused', 'completed')),
  target_daily_limit integer not null default 20,
  min_interval_minutes integer not null default 5,
  target_breakdown jsonb not null default '{}'::jsonb,
  description text,
  started_at timestamptz,
  paused_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.email_templates (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  key text not null,
  name text not null,
  category text not null,
  subject text not null,
  body text not null,
  placeholders text[] not null default '{}',
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (organisation_id, key)
);

create table if not exists public.email_threads (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  campaign_id uuid references public.campaigns(id) on delete set null,
  gmail_thread_id text,
  subject text,
  participant_email citext,
  last_message_at timestamptz,
  message_count integer not null default 0,
  status text not null default 'open' check (status in ('open', 'replied', 'positive', 'negative', 'bounced', 'unsubscribed', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, gmail_thread_id)
);

create index if not exists idx_email_threads_lead on public.email_threads(lead_id);
create index if not exists idx_email_threads_participant on public.email_threads(organisation_id, participant_email);

create table if not exists public.email_messages (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  thread_id uuid references public.email_threads(id) on delete set null,
  lead_id uuid references public.leads(id) on delete set null,
  campaign_id uuid references public.campaigns(id) on delete set null,
  template_id uuid references public.email_templates(id) on delete set null,
  direction text not null check (direction in ('outbound', 'inbound')),
  campaign_type text check (campaign_type in ('direct_cold', 'white_label', 'follow_up', 're_engagement', 'transactional')),
  status text not null default 'draft' check (status in (
    'draft', 'scheduled', 'sent', 'replied', 'positive_reply', 'negative_reply',
    'bounced', 'unsubscribed', 'meeting_booked', 'converted', 'failed'
  )),
  verification_source text not null default 'manual' check (verification_source in (
    'gmail_confirmed', 'imported', 'webhook_reported', 'manual', 'unverified'
  )),
  idempotency_key text,
  gmail_message_id text,
  gmail_thread_id text,
  from_email citext not null,
  to_email citext not null,
  cc_emails text[] not null default '{}',
  subject text not null,
  body_text text,
  body_html text,
  reply_sentiment text check (reply_sentiment in ('positive', 'neutral', 'negative', 'unsubscribe', 'bounce', 'auto_reply')),
  delivery_evidence jsonb not null default '{}'::jsonb,
  error_message text,
  scheduled_for timestamptz,
  sent_at timestamptz,
  replied_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, idempotency_key),
  unique (organisation_id, gmail_message_id)
);

create index if not exists idx_email_messages_org_sent on public.email_messages(organisation_id, sent_at desc);
create index if not exists idx_email_messages_lead on public.email_messages(lead_id);
create index if not exists idx_email_messages_to on public.email_messages(organisation_id, to_email);
create index if not exists idx_email_messages_status on public.email_messages(organisation_id, status);

create table if not exists public.suppression_list (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  email citext not null,
  normalised_email text not null,
  domain text,
  reason text not null check (reason in ('unsubscribed', 'bounced', 'do_not_contact', 'complaint', 'manual')),
  source text not null default 'manual',
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organisation_id, normalised_email)
);

create table if not exists public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  assigned_to uuid references public.profiles(id) on delete set null,
  sequence_step integer not null default 1,
  channel text not null default 'email' check (channel in ('email', 'whatsapp', 'call', 'linkedin', 'meeting')),
  title text not null,
  notes text,
  whatsapp_message text,
  due_at timestamptz not null,
  snoozed_until timestamptz,
  completed_at timestamptz,
  stopped_reason text,
  urgency text not null default 'normal' check (urgency in ('low', 'normal', 'high', 'critical')),
  status text not null default 'pending' check (status in ('pending', 'completed', 'snoozed', 'stopped', 'cancelled')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_follow_ups_due on public.follow_ups(organisation_id, status, due_at);
create index if not exists idx_follow_ups_lead on public.follow_ups(lead_id);

create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  client_id uuid,
  title text not null,
  description text,
  attendee_name text,
  attendee_email citext,
  meeting_link text,
  location text,
  google_event_id text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled', 'no_show', 'rescheduled')),
  outcome_notes text,
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_meetings_org_start on public.meetings(organisation_id, start_at);

-- ----------------------------------------------------------------------------
-- 5. Clients, Projects, Tasks, Service Catalogue
-- ----------------------------------------------------------------------------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  client_code text not null,
  business_name text not null,
  contact_person text,
  designation text,
  email citext,
  phone text,
  whatsapp text,
  website text,
  industry text,
  address text,
  city text,
  state text,
  country text default 'India',
  gstin text,
  status text not null default 'active' check (status in ('active', 'inactive', 'churned', 'prospect')),
  account_manager uuid references public.profiles(id) on delete set null,
  renewal_date date,
  onboarding_checklist jsonb not null default '[]'::jsonb,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, client_code)
);

create index if not exists idx_clients_org on public.clients(organisation_id) where deleted_at is null;

alter table public.meetings
  add constraint fk_meetings_client
  foreign key (client_id) references public.clients(id) on delete set null;

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  code text not null,
  category text not null,
  name text not null,
  description text,
  billing_type text not null default 'one_time' check (billing_type in ('one_time', 'monthly', 'per_unit', 'package')),
  unit_label text not null default 'project',
  default_price numeric(14,2) not null default 0,
  deliverables text[] not null default '{}',
  is_bundle boolean not null default false,
  bundle_items jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  is_internal_only boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, code)
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  quotation_id uuid,
  name text not null,
  service_category text not null default 'Website Development',
  description text,
  stage text not null default 'onboarding' check (stage in (
    'onboarding', 'discovery', 'in_progress', 'review', 'revision', 'completed', 'on_hold', 'cancelled'
  )),
  budget numeric(14,2) not null default 0,
  start_date date,
  deadline date,
  completed_date date,
  assigned_to uuid references public.profiles(id) on delete set null,
  progress_pct integer not null default 0 check (progress_pct >= 0 and progress_pct <= 100),
  revision_count integer not null default 0,
  max_revisions integer not null default 2,
  deliverables jsonb not null default '[]'::jsonb,
  onboarding_checklist jsonb not null default '[]'::jsonb,
  client_feedback text,
  deleted_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_org_stage on public.projects(organisation_id, stage) where deleted_at is null;
create index if not exists idx_projects_client on public.projects(client_id);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  parent_task_id uuid references public.tasks(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'review', 'done', 'blocked')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  assigned_to uuid references public.profiles(id) on delete set null,
  due_date date,
  sort_order integer not null default 0,
  completed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_project on public.tasks(project_id);
create index if not exists idx_tasks_assigned on public.tasks(assigned_to, status);

-- ----------------------------------------------------------------------------
-- 6. Quotations, Items, Versions
-- ----------------------------------------------------------------------------
create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  quotation_number text not null,
  lead_id uuid references public.leads(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  template_style text not null default 'modern_agency' check (template_style in ('minimal_corporate', 'premium_creative', 'modern_agency')),
  status text not null default 'draft' check (status in ('draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired')),
  title text not null,
  description text,
  scope_of_work text,
  deliverables text[] not null default '{}',
  recipient_name text not null,
  recipient_company text,
  recipient_email citext,
  recipient_phone text,
  recipient_address text,
  recipient_gstin text,
  issue_date date not null default current_date,
  valid_until date not null,
  subtotal numeric(14,2) not null default 0,
  discount_type text not null default 'flat' check (discount_type in ('flat', 'percent')),
  discount_value numeric(14,2) not null default 0,
  discount_amount numeric(14,2) not null default 0,
  taxable_amount numeric(14,2) not null default 0,
  gst_enabled boolean not null default false,
  gst_rate numeric(5,2) not null default 0,
  gst_amount numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  amount_in_words text,
  payment_milestones jsonb not null default '[{"label":"Advance Payment","percent":50},{"label":"Before Final Delivery","percent":50}]'::jsonb,
  delivery_timeline text,
  revision_policy text default 'Includes up to 2 rounds of revisions per milestone. Additional revisions are billed separately.',
  terms_and_conditions text,
  signatory_name text default 'Nithya Siluvairaj',
  signatory_title text default 'Founder, Two Pencils Design Studio',
  include_upi_qr boolean not null default false,
  include_bank_details boolean not null default true,
  share_token text unique,
  share_expires_at timestamptz,
  version_number integer not null default 1,
  sent_at timestamptz,
  viewed_at timestamptz,
  accepted_at timestamptz,
  rejected_at timestamptz,
  notes text,
  deleted_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, quotation_number)
);

alter table public.projects
  add constraint fk_projects_quotation
  foreign key (quotation_id) references public.quotations(id) on delete set null;

create table if not exists public.quotation_items (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  title text not null,
  description text,
  quantity numeric(10,2) not null default 1,
  unit_label text default 'unit',
  unit_price numeric(14,2) not null default 0,
  line_total numeric(14,2) not null default 0,
  sort_order integer not null default 0
);

create table if not exists public.quotation_versions (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  version_number integer not null,
  snapshot jsonb not null,
  change_summary text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7. Invoices, Items, Payments, Expenses
-- ----------------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  invoice_number text not null,
  quotation_id uuid references public.quotations(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  invoice_type text not null default 'standard' check (invoice_type in ('standard', 'advance', 'final', 'recurring', 'milestone')),
  recurrence_interval text check (recurrence_interval in ('monthly', 'quarterly', 'yearly')),
  status text not null default 'draft' check (status in ('draft', 'sent', 'partially_paid', 'paid', 'overdue', 'cancelled')),
  recipient_name text not null,
  recipient_company text,
  recipient_email citext,
  recipient_phone text,
  recipient_address text,
  recipient_gstin text,
  issue_date date not null default current_date,
  due_date date not null,
  subtotal numeric(14,2) not null default 0,
  discount_amount numeric(14,2) not null default 0,
  gst_enabled boolean not null default false,
  gst_rate numeric(5,2) not null default 0,
  gst_amount numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  balance_due numeric(14,2) not null default 0,
  amount_in_words text,
  terms_and_conditions text,
  notes text,
  include_upi_qr boolean not null default true,
  sent_at timestamptz,
  paid_at timestamptz,
  deleted_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, invoice_number)
);

create index if not exists idx_invoices_org_status on public.invoices(organisation_id, status) where deleted_at is null;
create index if not exists idx_invoices_client on public.invoices(client_id);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  title text not null,
  description text,
  quantity numeric(10,2) not null default 1,
  unit_price numeric(14,2) not null default 0,
  line_total numeric(14,2) not null default 0,
  sort_order integer not null default 0
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  receipt_number text not null,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  amount numeric(14,2) not null check (amount > 0),
  payment_date date not null default current_date,
  payment_method text not null default 'upi' check (payment_method in ('upi', 'bank_transfer', 'neft_rtgs', 'imps', 'card', 'cash', 'cheque', 'other')),
  reference_number text,
  notes text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organisation_id, receipt_number)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  category text not null check (category in ('freelancer', 'software', 'marketing', 'project_cost', 'office', 'travel', 'salary', 'tax', 'other')),
  vendor text,
  amount numeric(14,2) not null check (amount > 0),
  expense_date date not null default current_date,
  payment_method text default 'bank_transfer',
  receipt_url text,
  notes text,
  is_recurring boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_expenses_org_date on public.expenses(organisation_id, expense_date desc) where deleted_at is null;

-- ----------------------------------------------------------------------------
-- 8. Documents & Branded Letterheads
-- ----------------------------------------------------------------------------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  employee_id uuid references public.profiles(id) on delete set null,
  category text not null check (category in ('proposal', 'quotation', 'invoice', 'receipt', 'letterhead', 'contract', 'audit', 'attachment', 'other')),
  title text not null,
  file_path text,
  file_name text,
  mime_type text,
  file_size_bytes bigint,
  is_private boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  uploaded_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.letterheads (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  reference_number text not null,
  template_type text not null default 'general_business_letter',
  title text not null,
  recipient_name text,
  recipient_designation text,
  recipient_company text,
  recipient_address text,
  issue_date date not null default current_date,
  subject text not null,
  body_html text not null,
  header_text text,
  footer_text text,
  include_signature boolean not null default true,
  include_stamp boolean not null default false,
  signatory_name text default 'Nithya Siluvairaj',
  signatory_title text default 'Founder, Two Pencils Design Studio',
  client_id uuid references public.clients(id) on delete set null,
  employee_id uuid references public.profiles(id) on delete set null,
  is_template boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, reference_number)
);

-- ----------------------------------------------------------------------------
-- 9. Website Audits & Market Intelligence
-- ----------------------------------------------------------------------------
create table if not exists public.website_audits (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  url text not null,
  final_url text,
  http_status integer,
  audit_score integer not null default 0 check (audit_score >= 0 and audit_score <= 100),
  checks jsonb not null default '[]'::jsonb,
  issues jsonb not null default '[]'::jsonb,
  unavailable_checks text[] not null default '{}',
  recommended_services text[] not null default '{}',
  business_impact text,
  summary text,
  raw_metrics jsonb not null default '{}'::jsonb,
  audited_by uuid references public.profiles(id) on delete set null,
  audited_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.market_research (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  location_city text not null,
  state text default 'Tamil Nadu',
  country text default 'India',
  industry text not null,
  source_url text,
  evidence_notes text,
  local_agency_competition text check (local_agency_competition in ('low', 'moderate', 'high', 'unknown')),
  competition_evidence text,
  sample_size integer not null default 0,
  research_date date not null default current_date,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 10. Automation Centre, Integrations, Webhooks, Notifications, Audit Logs
-- ----------------------------------------------------------------------------
create table if not exists public.integrations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  provider text not null check (provider in (
    'gmail', 'google_calendar', 'google_sheets', 'n8n', 'chatgpt_sync',
    'whatsapp_business', 'ai_provider', 'pagespeed'
  )),
  display_name text not null,
  status text not null default 'disconnected' check (status in ('disconnected', 'connected', 'error', 'tracking_only', 'paused')),
  account_email text,
  config jsonb not null default '{}'::jsonb,
  encrypted_credentials text,
  last_synced_at timestamptz,
  last_error text,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, provider)
);

create table if not exists public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  automation_name text not null,
  connected_system text not null,
  verification_level text not null default 'webhook_reported' check (verification_level in (
    'gmail_confirmed', 'imported', 'webhook_reported', 'unverified'
  )),
  status text not null default 'running' check (status in ('running', 'success', 'partial', 'failed', 'pending')),
  records_processed integer not null default 0,
  records_succeeded integer not null default 0,
  records_failed integer not null default 0,
  records_pending integer not null default 0,
  error_message text,
  retry_count integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_automation_runs_org on public.automation_runs(organisation_id, started_at desc);

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references public.organisations(id) on delete cascade,
  endpoint text not null,
  idempotency_key text,
  payload jsonb not null,
  headers_summary jsonb not null default '{}'::jsonb,
  signature_valid boolean not null default false,
  status text not null default 'received' check (status in ('received', 'processed', 'duplicate', 'failed')),
  error_message text,
  retry_count integer not null default 0,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (endpoint, idempotency_key)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  type text not null check (type in ('info', 'success', 'warning', 'error', 'lead', 'email', 'follow_up', 'meeting', 'invoice', 'automation')),
  title text not null,
  body text,
  link_url text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user on public.notifications(user_id, is_read, created_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid references public.organisations(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  changes jsonb not null default '{}'::jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_org on public.audit_logs(organisation_id, created_at desc);

create table if not exists public.jarvis_messages (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  mode text not null default 'rule_based' check (mode in ('rule_based', 'ai_api')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 11. Atomic Document Number Generator RPC
-- ----------------------------------------------------------------------------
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
  insert into public.document_sequences (organisation_id, doc_type, fiscal_year, last_number)
  values (p_org_id, p_doc_type, p_year, 1)
  on conflict (organisation_id, doc_type, fiscal_year)
  do update set last_number = public.document_sequences.last_number + 1
  returning last_number into v_next;

  return format('%s-%s-%s', p_prefix, p_year, lpad(v_next::text, 4, '0'));
end;
$$;

-- ----------------------------------------------------------------------------
-- 12. Attach updated_at triggers
-- ----------------------------------------------------------------------------
do $$
declare
  t text;
  tables text[] := array[
    'organisations', 'profiles', 'settings', 'leads', 'lead_contacts',
    'campaigns', 'email_templates', 'email_threads', 'email_messages',
    'follow_ups', 'meetings', 'clients', 'services', 'projects', 'tasks',
    'quotations', 'invoices', 'expenses', 'letterheads', 'market_research',
    'integrations'
  ];
begin
  foreach t in array tables loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', t, t);
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t, t
    );
  end loop;
end $$;
-- ============================================================================
-- Two Pencils OS â€” 0002_rls_and_storage.sql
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
-- ============================================================================
-- Two Pencils OS â€” 0003_seed_defaults.sql
-- Seeds ONLY non-fabricated configuration defaults specified for
-- Two Pencils Design Studio. No fake leads, clients, emails, or admin users.
-- ============================================================================

-- Roles
insert into public.roles (key, name, description) values
  ('super_admin', 'Super Admin', 'Full system access, integrations, security, backup, and team management.'),
  ('founder', 'Founder', 'Full agency, sales, client, financial, and administration access.'),
  ('manager', 'Manager', 'Manages leads, campaigns, clients, projects, quotations, and team operations.'),
  ('sales_executive', 'Sales Executive', 'Manages assigned leads, outreach tracking, follow-ups, meetings, and quotations.'),
  ('designer', 'Designer', 'Accesses assigned design projects, tasks, deliverables, and files.'),
  ('developer', 'Developer', 'Accesses assigned web/automation projects, tasks, and website audits.'),
  ('accountant', 'Accountant', 'Accesses invoices, payment receipts, expenses, financial dashboards, and tax settings.')
on conflict (key) do nothing;

-- Permissions
insert into public.permissions (key, module, description) values
  ('dashboard.view', 'dashboard', 'View main agency dashboard'),
  ('leads.read', 'leads', 'View leads'),
  ('leads.write', 'leads', 'Create and edit leads'),
  ('leads.delete', 'leads', 'Archive or delete leads'),
  ('leads.import_export', 'leads', 'Import and export CSV/Excel leads'),
  ('email.view', 'email', 'View email campaigns and tracking'),
  ('email.send_toggle', 'email', 'Enable or pause CRM-controlled sending'),
  ('quotations.read', 'quotations', 'View quotations'),
  ('quotations.write', 'quotations', 'Create and edit quotations'),
  ('invoices.read', 'invoices', 'View invoices and payment receipts'),
  ('invoices.write', 'invoices', 'Create invoices and record payments'),
  ('finance.read', 'finance', 'View revenue, expenses, and profit overview'),
  ('finance.write', 'finance', 'Manage expenses and financial settings'),
  ('clients.manage', 'clients', 'Manage clients and onboarding'),
  ('projects.manage', 'projects', 'Manage projects and tasks'),
  ('letterhead.manage', 'letterhead', 'Generate branded letterheads'),
  ('automation.manage', 'automation', 'Configure integrations and webhooks'),
  ('team.manage', 'admin', 'Invite and manage team members'),
  ('settings.manage', 'admin', 'Update brand and system settings'),
  ('backup.export', 'admin', 'Export full data backups')
on conflict (key) do nothing;

-- Default Organisation: Two Pencils Design Studio
insert into public.organisations (
  id, name, slug, founder_name, co_founder_name, email, phone, whatsapp,
  website, design_portfolio_url, web_portfolio_url, city, state, country,
  currency, timezone, date_format, brand_color, gst_enabled
) values (
  '00000000-0000-0000-0000-000000000001',
  'Two Pencils Design Studio',
  'two-pencils',
  'Nithya Siluvairaj',
  'Samraj',
  'contact@twopencils.design',
  '+91 9962276768',
  '+91 9962276768',
  'https://www.twopencils.design',
  'https://twopencils.framer.website/',
  'https://two-pencils-website-portfolio.vercel.app/',
  'Chennai',
  'Tamil Nadu',
  'India',
  'INR',
  'Asia/Kolkata',
  'DD/MM/YYYY',
  '#FF5C35',
  false
) on conflict (slug) do nothing;

-- Default Target Locations
insert into public.target_locations (organisation_id, country, state, city, priority) values
  ('00000000-0000-0000-0000-000000000001', 'India', 'Tamil Nadu', 'Chennai', 'primary'),
  ('00000000-0000-0000-0000-000000000001', 'India', 'Tamil Nadu', 'Coimbatore', 'primary'),
  ('00000000-0000-0000-0000-000000000001', 'India', 'Tamil Nadu', 'Tiruppur', 'test'),
  ('00000000-0000-0000-0000-000000000001', 'India', 'Tamil Nadu', 'Karur', 'test')
on conflict (organisation_id, country, state, city) do nothing;

-- Default Target Industries
insert into public.target_industries (organisation_id, name, category) values
  ('00000000-0000-0000-0000-000000000001', 'Dental clinics', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Aesthetic clinics', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Dermatology clinics', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Manufacturers', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Textile exporters', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Engineering companies', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Industrial suppliers', 'high_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Cafes', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Restaurants', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Bakeries', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Schools', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Preschools', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Real estate businesses', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Interior designers', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Hospitals', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Wellness centres', 'secondary_priority'),
  ('00000000-0000-0000-0000-000000000001', 'Branding agencies', 'white_label'),
  ('00000000-0000-0000-0000-000000000001', 'Digital marketing agencies', 'white_label'),
  ('00000000-0000-0000-0000-000000000001', 'Website development agencies', 'white_label'),
  ('00000000-0000-0000-0000-000000000001', 'Creative studios', 'white_label'),
  ('00000000-0000-0000-0000-000000000001', 'Small agencies (2-50 employees)', 'white_label')
on conflict (organisation_id, name) do nothing;

-- Default Lead Sources
insert into public.lead_sources (organisation_id, name, channel) values
  ('00000000-0000-0000-0000-000000000001', 'Manual Research', 'manual'),
  ('00000000-0000-0000-0000-000000000001', 'Excel Import (Day 1)', 'excel_import'),
  ('00000000-0000-0000-0000-000000000001', 'CSV Import', 'csv_import'),
  ('00000000-0000-0000-0000-000000000001', 'Google Sheets Sync', 'google_sheets'),
  ('00000000-0000-0000-0000-000000000001', 'n8n Automation', 'n8n_webhook'),
  ('00000000-0000-0000-0000-000000000001', 'ChatGPT Outreach Sync', 'chatgpt_sync'),
  ('00000000-0000-0000-0000-000000000001', 'Website Enquiry', 'website'),
  ('00000000-0000-0000-0000-000000000001', 'Referral', 'referral')
on conflict (organisation_id, name) do nothing;

-- Internal Service & Pricing Catalogue (editable defaults, internal only)
insert into public.services (organisation_id, code, category, name, billing_type, unit_label, default_price, sort_order) values
  ('00000000-0000-0000-0000-000000000001', 'WEB-LP', 'Website Development', 'Landing Page', 'one_time', 'page', 3500, 10),
  ('00000000-0000-0000-0000-000000000001', 'WEB-BASIC', 'Website Development', 'Basic Website', 'one_time', 'project', 10000, 20),
  ('00000000-0000-0000-0000-000000000001', 'WEB-BIZ', 'Website Development', 'Business Website', 'one_time', 'project', 18000, 30),
  ('00000000-0000-0000-0000-000000000001', 'WEB-ADV', 'Website Development', 'Advanced Website', 'one_time', 'project', 25000, 40),
  ('00000000-0000-0000-0000-000000000001', 'DM-START', 'Digital Marketing Monthly', 'Digital Marketing â€” Starter', 'monthly', 'month', 6999, 50),
  ('00000000-0000-0000-0000-000000000001', 'DM-GROW', 'Digital Marketing Monthly', 'Digital Marketing â€” Growth', 'monthly', 'month', 15999, 60),
  ('00000000-0000-0000-0000-000000000001', 'DM-PRO', 'Digital Marketing Monthly', 'Digital Marketing â€” Pro', 'monthly', 'month', 24999, 70),
  ('00000000-0000-0000-0000-000000000001', 'SEO-START', 'SEO Monthly', 'SEO â€” Starter', 'monthly', 'month', 7500, 80),
  ('00000000-0000-0000-0000-000000000001', 'SEO-GROW', 'SEO Monthly', 'SEO â€” Growth', 'monthly', 'month', 13999, 90),
  ('00000000-0000-0000-0000-000000000001', 'SEO-PRO', 'SEO Monthly', 'SEO â€” Pro', 'monthly', 'month', 24999, 100),
  ('00000000-0000-0000-0000-000000000001', 'PKG-START', 'Business Launch Packages', 'Launch Starter', 'package', 'package', 24999, 110),
  ('00000000-0000-0000-0000-000000000001', 'PKG-PRO', 'Business Launch Packages', 'Launch Pro', 'package', 'package', 44999, 120),
  ('00000000-0000-0000-0000-000000000001', 'IND-LOGO', 'Individual Services', 'Logo Design', 'one_time', 'logo', 6000, 130),
  ('00000000-0000-0000-0000-000000000001', 'IND-SMPOST', 'Individual Services', 'Social Media Post', 'per_unit', 'post', 350, 140),
  ('00000000-0000-0000-0000-000000000001', 'IND-REEL', 'Individual Services', 'Reel Editing', 'per_unit', 'reel', 650, 150),
  ('00000000-0000-0000-0000-000000000001', 'IND-FLYER', 'Individual Services', 'Flyer Design', 'per_unit', 'flyer', 400, 160),
  ('00000000-0000-0000-0000-000000000001', 'IND-POSTER', 'Individual Services', 'Poster Design', 'per_unit', 'poster', 800, 170),
  ('00000000-0000-0000-0000-000000000001', 'IND-STANDEE', 'Individual Services', 'Standee Design', 'per_unit', 'standee', 2000, 180),
  ('00000000-0000-0000-0000-000000000001', 'IND-MENU', 'Individual Services', 'Menu Design', 'one_time', 'menu', 1200, 190),
  ('00000000-0000-0000-0000-000000000001', 'IND-BANNER', 'Individual Services', 'Banner Design', 'per_unit', 'banner', 800, 200),
  ('00000000-0000-0000-0000-000000000001', 'IND-NEWS', 'Individual Services', 'Newsletter Design', 'per_unit', 'newsletter', 650, 210),
  ('00000000-0000-0000-0000-000000000001', 'IND-BROCH', 'Individual Services', 'Brochure Design per Page', 'per_unit', 'page', 300, 220)
on conflict (organisation_id, code) do nothing;

-- Default Settings
insert into public.settings (organisation_id, key, value, description) values
  ('00000000-0000-0000-0000-000000000001', 'email_sending_control', '{
    "tracking_only_mode": true,
    "crm_sending_enabled": false,
    "external_automation_confirmed_off": false,
    "kill_switch": false,
    "daily_limit_direct": 20,
    "daily_limit_white_label": 5,
    "total_daily_limit": 25,
    "min_interval_minutes": 5,
    "intended_sender": "contact@twopencils.design",
    "direct_breakdown": {
      "dental_or_aesthetic_clinics": 10,
      "manufacturers": 7,
      "cafes": 3,
      "tiruppur_knitwear_test_max": 2,
      "karur_home_textile_test_max": 2
    }
  }'::jsonb, 'Controls tracking-only safety mode and outreach rate limits'),
  ('00000000-0000-0000-0000-000000000001', 'lead_scoring_rules', '{
    "verified_service_requirement": 20,
    "relevant_business_opportunity": 15,
    "verified_decision_maker": 15,
    "expansion_or_buying_signal": 15,
    "budget_compatibility": 10,
    "service_portfolio_relevance": 10,
    "positive_email_engagement": 15
  }'::jsonb, 'Editable 100-point rule-based lead scoring weights'),
  ('00000000-0000-0000-0000-000000000001', 'follow_up_schedule', '{
    "step_1_days": 3,
    "step_2_days": 7,
    "step_3_days": 14,
    "stop_on_reply": true,
    "stop_on_bounce": true,
    "stop_on_opt_out": true,
    "stop_on_won_lost": true
  }'::jsonb, 'Default reminder schedule in days'),
  ('00000000-0000-0000-0000-000000000001', 'tax_settings', '{
    "gst_enabled": false,
    "gst_rate": 18,
    "gstin": ""
  }'::jsonb, 'Optional tax configuration â€” disabled by default')
on conflict (organisation_id, key) do nothing;

-- Default Disconnected Integration Entries
insert into public.integrations (organisation_id, provider, display_name, status, config) values
  ('00000000-0000-0000-0000-000000000001', 'gmail', 'Gmail API', 'disconnected', '{"expected_sender":"contact@twopencils.design"}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'google_calendar', 'Google Calendar API', 'disconnected', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'google_sheets', 'Google Sheets API', 'disconnected', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'n8n', 'n8n Webhooks', 'disconnected', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'chatgpt_sync', 'ChatGPT Outreach Sync', 'tracking_only', '{"note":"Reconciled via Gmail and shared imports. Direct ChatGPT scheduled-task API is unavailable."}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'whatsapp_business', 'WhatsApp Business API', 'disconnected', '{"fallback":"click_to_chat","number":"919962276768"}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'ai_provider', 'AI Provider (Jarvis)', 'disconnected', '{"fallback":"rule_based"}'::jsonb)
on conflict (organisation_id, provider) do nothing;

-- Default Campaigns (tracking-only initially)
insert into public.campaigns (organisation_id, name, campaign_type, status, target_daily_limit, min_interval_minutes, target_breakdown) values
  ('00000000-0000-0000-0000-000000000001', 'Direct Cold Outreach', 'direct_cold', 'tracking_only', 20, 5, '{"clinics":10,"manufacturers":7,"cafes":3,"tiruppur_max":2,"karur_max":2}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'White-Label Agency Outreach', 'white_label', 'tracking_only', 5, 5, '{"agencies":5}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'Follow-up Sequence', 'follow_up', 'tracking_only', 25, 5, '{"schedule_days":[3,7,14]}'::jsonb),
  ('00000000-0000-0000-0000-000000000001', 'Re-engagement Campaign', 're_engagement', 'draft', 10, 5, '{}'::jsonb)
on conflict do nothing;

-- Default Email Templates (exact Two Pencils signature & placeholders)
insert into public.email_templates (organisation_id, key, name, category, subject, body, placeholders, is_default) values
  (
    '00000000-0000-0000-0000-000000000001',
    'dental_clinic_outreach',
    'Dental clinic outreach',
    'Outreach',
    'Quick idea for {{business_name}} in {{city}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}}. Addressing this with {{suggested_solution}} could make it simpler for patients in {{city}} to discover and enquire with your clinic.\n\nWe are Two Pencils Design Studio â€” a multidisciplinary branding, web, SEO and creative studio working with growing clinics and businesses.\n\nWould you be open to starting with a small paid {{service}} project?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'aesthetic_clinic_outreach',
    'Aesthetic clinic outreach',
    'Outreach',
    'A small idea to elevate {{business_name}} online',
    E'Hello {{business_name}} team,\n\nWhile reviewing {{business_name}}, I noticed {{observed_problem}}. A focused {{suggested_solution}} can help present your treatments clearly and capture qualified enquiries.\n\nAt Two Pencils Design Studio, we support clinics with branding, websites, social creatives and local SEO.\n\nWould you consider exploring a small paid {{service}} engagement?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'manufacturer_outreach',
    'Manufacturer outreach',
    'Outreach',
    'Improving enquiry readiness for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI was looking at your business in {{city}} and noticed {{observed_problem}}. {{suggested_solution}} would help industrial buyers review your capabilities and reach out directly.\n\nTwo Pencils Design Studio builds catalogues, B2B websites, branding systems and search visibility for manufacturers.\n\nWould you be interested in discussing a small paid {{service}} project?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'textile_exporter_outreach',
    'Textile exporter outreach',
    'Outreach',
    'Export-ready digital presence for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI came across {{business_name}} in {{city}} and noticed {{observed_problem}}. {{suggested_solution}} can make it easier for international buyers to evaluate your product lines and request quotes.\n\nWe are Two Pencils Design Studio, specialising in branding, B2B websites, product catalogues and digital marketing.\n\nWould you be open to a short chat about a small paid {{service}} project?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'cafe_outreach',
    'Cafe outreach',
    'Outreach',
    'Idea for {{business_name}}''s online presence',
    E'Hello {{business_name}} team,\n\nI checked out {{business_name}} in {{city}} and noticed {{observed_problem}}. {{suggested_solution}} can turn local discovery into more walk-ins and direct orders.\n\nTwo Pencils Design Studio helps cafes with menus, branding, reels, websites and local marketing.\n\nWould you be open to starting with a small paid {{service}} project?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'white_label_collaboration',
    'White-label collaboration',
    'White Label',
    'Reliable white-label design & web partner for {{business_name}}',
    E'Hello {{contact_name}},\n\nI noticed {{business_name}} handles {{observed_problem}}. When client demand spikes, having a quiet, dependable white-label team helps keep delivery sharp without expanding full-time payroll.\n\nTwo Pencils Design Studio partners with agencies on white-label branding, graphic design, website development, SEO assets and video editing.\n\nWould you be open to testing us on a single small paid overflow task?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWebsite: https://www.twopencils.design/\nDesign: https://twopencils.framer.website/\nWeb: https://two-pencils-website-portfolio.vercel.app/\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','industry','city','website','observed_problem','suggested_solution','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'first_follow_up',
    'First follow-up',
    'Follow-up',
    'Following up â€” {{business_name}}',
    E'Hello {{business_name}} team,\n\nSharing a brief follow-up on my earlier note regarding {{observed_problem}}.\n\nIf improving this via {{service}} is on your radar this month, I would be happy to send a concise scope and quote.\n\nReply here or message https://wa.me/919962276768\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','contact_name','observed_problem','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'second_follow_up',
    'Second follow-up',
    'Follow-up',
    'Closing the loop â€” {{business_name}}',
    E'Hello {{business_name}} team,\n\nI know schedules fill up quickly, so I will keep this brief. If {{service}} is a priority later this quarter, feel free to save our details or reach out anytime.\n\nWebsite: https://www.twopencils.design/\nWhatsApp: https://wa.me/919962276768\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'meeting_confirmation',
    'Meeting confirmation',
    'Client Lifecycle',
    'Meeting confirmed â€” Two Pencils Design Studio Ã— {{business_name}}',
    E'Hello {{contact_name}},\n\nThank you for confirming our discussion regarding {{service}} for {{business_name}}. We look forward to speaking with you and outlining practical next steps.\n\nFor quick updates, reach us at https://wa.me/919962276768\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design',
    array['business_name','contact_name','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'quotation_follow_up',
    'Quotation follow-up',
    'Sales',
    'Checking in on our quotation â€” {{business_name}}',
    E'Hello {{contact_name}},\n\nI hope you had a chance to review our quotation for {{service}}. Please let me know if you have any questions about the scope, deliverables or milestones â€” happy to adjust if needed.\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design',
    array['business_name','contact_name','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'client_onboarding',
    'Client onboarding',
    'Client Lifecycle',
    'Welcome to Two Pencils Design Studio, {{business_name}}!',
    E'Hello {{contact_name}},\n\nWe are excited to kick off {{service}} with {{business_name}}.\n\nTo begin smoothly, please share your existing brand assets, points of contact and any reference links by replying to this email or messaging us on WhatsApp at https://wa.me/919962276768.\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design',
    array['business_name','contact_name','service','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'website_development',
    'Website development',
    'Service Outreach',
    'Modern website idea for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}} on your current web presence. {{suggested_solution}} can improve mobile usability, speed and enquiry conversions.\n\nPortfolio: https://two-pencils-website-portfolio.vercel.app/\n\nWould you like to discuss a small paid website upgrade?\n\nYou can reply by email or start a conversation at https://wa.me/919962276768\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','observed_problem','suggested_solution','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'branding_outreach',
    'Branding',
    'Service Outreach',
    'Brand consistency idea for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}}. A cohesive visual system ({{suggested_solution}}) helps build immediate trust across digital and print touchpoints.\n\nDesign portfolio: https://twopencils.framer.website/\n\nWould you be open to a short chat about a focused branding project?\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','observed_problem','suggested_solution','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'seo_outreach',
    'SEO',
    'Service Outreach',
    'Search visibility observation for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}} affecting how {{business_name}} shows up in local searches in {{city}}. {{suggested_solution}} can strengthen organic discovery over time.\n\nWould you consider starting with a small paid SEO audit and fix sprint?\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','city','observed_problem','suggested_solution','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'digital_marketing_outreach',
    'Digital marketing',
    'Service Outreach',
    'Growth opportunity for {{business_name}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}}. Combining {{suggested_solution}} with structured enquiry tracking helps measure real return from every campaign.\n\nWould you be open to discussing a small paid pilot month?\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','observed_problem','suggested_solution','sender_name'],
    true
  ),
  (
    '00000000-0000-0000-0000-000000000001',
    'ai_automation_outreach',
    'AI automation',
    'Service Outreach',
    'Streamlining enquiries at {{business_name}}',
    E'Hello {{business_name}} team,\n\nI noticed {{observed_problem}}. Simple enquiry and follow-up automation ({{suggested_solution}}) helps teams respond faster without missing leads.\n\nWould you be open to a quick call about a small paid automation setup?\n\nWarm regards,\n{{sender_name}} | Founder\nTwo Pencils Design Studio\ncontact@twopencils.design\n\nIf this isn''t relevant, please let me know and we won''t follow up.',
    array['business_name','observed_problem','suggested_solution','sender_name'],
    true
  )
on conflict (organisation_id, key) do nothing;
