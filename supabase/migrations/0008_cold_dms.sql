-- Instagram & WhatsApp Cold DM outreach tracking
create table if not exists public.cold_dms (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  channel text not null check (channel in ('instagram', 'whatsapp')),
  lead_name text not null,
  business_name text,
  phone text,
  instagram_handle text,
  industry text,
  city text,
  status text not null default 'sent' check (
    status in (
      'draft',
      'sent',
      'replied',
      'positive_reply',
      'negative_reply',
      'interested',
      'meeting_booked',
      'converted',
      'no_reply'
    )
  ),
  message_text text,
  source text not null default 'manual' check (source in ('manual', 'lead_autofill', 'webhook')),
  sent_at timestamptz default now(),
  replied_at timestamptz,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cold_dms_org_created on public.cold_dms (organisation_id, created_at desc);
create index if not exists idx_cold_dms_org_channel on public.cold_dms (organisation_id, channel);
create index if not exists idx_cold_dms_org_status on public.cold_dms (organisation_id, status);
create index if not exists idx_cold_dms_lead on public.cold_dms (lead_id);

alter table public.cold_dms enable row level security;

create policy cold_dms_select_org on public.cold_dms
  for select using (organisation_id = public.current_org_id());

create policy cold_dms_insert_sales on public.cold_dms
  for insert with check (
    organisation_id = public.current_org_id()
    and public.current_role_key() in ('super_admin', 'founder', 'manager', 'sales_executive')
  );

create policy cold_dms_update_sales on public.cold_dms
  for update using (
    organisation_id = public.current_org_id()
    and public.current_role_key() in ('super_admin', 'founder', 'manager', 'sales_executive')
  )
  with check (
    organisation_id = public.current_org_id()
    and public.current_role_key() in ('super_admin', 'founder', 'manager', 'sales_executive')
  );

create policy cold_dms_delete_mgr on public.cold_dms
  for delete using (
    organisation_id = public.current_org_id()
    and public.current_role_key() in ('super_admin', 'founder', 'manager')
  );
