create table if not exists public.social_events (
 id uuid primary key default gen_random_uuid(),
 organisation_id uuid not null references public.organisations(id) on delete cascade,
 channel text not null check(channel in ('instagram','whatsapp')),
 sender text not null,
 provider_id text not null,
 received_at timestamptz not null,
 message text not null,
 state text not null check(state in ('review','stop','claimed','accepted','failed','blocked')),
 reply_id text,
 unique(organisation_id,channel,provider_id)
);
alter table public.social_events enable row level security;
revoke all on public.social_events from anon, authenticated;
grant select,insert,update on public.social_events to service_role;
create index if not exists social_by_sender on public.social_events(organisation_id,channel,sender,received_at desc);
create unique index if not exists social_one_attempt_daily on public.social_events
 (organisation_id,channel,sender,((received_at at time zone 'Asia/Kolkata')::date))
 where state in ('claimed','accepted','failed');
