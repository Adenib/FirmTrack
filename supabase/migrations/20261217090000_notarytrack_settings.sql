-- One row per firm: what the client portal tells clients about paying.
-- RLS with no policies, like the other NotaryTrack tables.
create table if not exists public.notarytrack_settings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references public.organizations(id) on delete cascade,
  payment_instructions text,
  updated_at timestamptz not null default now()
);
alter table public.notarytrack_settings enable row level security;
