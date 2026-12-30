-- ============================================================================
-- Two Pencils OS — 0001_core_schema.sql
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
