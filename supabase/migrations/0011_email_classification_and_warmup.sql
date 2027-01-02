-- Expand email_messages classification types and warm-up / review metadata
alter table public.email_messages
  drop constraint if exists email_messages_campaign_type_check;

alter table public.email_messages
  add constraint email_messages_campaign_type_check
  check (
    campaign_type in (
      'direct_cold',
      'white_label',
      'follow_up',
      're_engagement',
      'warm_up',
      'client_communication',
      'internal_communication',
      'transactional',
      'unclassified'
    )
  );

alter table public.email_messages
  add column if not exists classification_reason text,
  add column if not exists gmail_labels text[] not null default '{}',
  add column if not exists is_excluded_from_metrics boolean not null default false,
  add column if not exists sheet_matched boolean not null default false;

create index if not exists idx_email_messages_org_class
  on public.email_messages (organisation_id, campaign_type, is_excluded_from_metrics);
