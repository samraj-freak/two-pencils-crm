-- Add lead_source column to clients
alter table public.clients
  add column if not exists lead_source text;
