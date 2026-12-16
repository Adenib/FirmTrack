-- NotaryTrack MVP: administration of physical notarisation. Firm sets up
-- Notaries and services; clients apply through a portal; the firm records
-- payments it receives directly, the Notary records the act, and the public
-- can verify a certificate. See docs/NotaryTrack-Build-Plan.md.
--
-- Access: RLS is enabled with NO policies, so signed-in and anonymous users
-- cannot read or write these tables directly -- only server routes (service
-- role) can, after checking tenant, role and assignment. This is stricter
-- than other modules because the rows include identity checks and clients
-- who are not staff.
--
-- Files live in the existing private 'documents' bucket under
-- {tenantId}/notarytrack/..., so backup and organisation deletion cover them.

create table if not exists public.notarytrack_notary_profiles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.users(id),
  registration_number text not null,
  state text,
  appointment_date date,
  evidence_path text,
  status text not null default 'pending' check (status in ('pending', 'verified', 'active', 'suspended', 'revoked', 'expired')),
  expires_on date,
  verified_by uuid references public.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists notarytrack_notary_profiles_user_uq on public.notarytrack_notary_profiles (tenant_id, user_id);
alter table public.notarytrack_notary_profiles enable row level security;

create table if not exists public.notarytrack_services (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  category text not null,
  description text,
  fee numeric(12, 2) not null default 0 check (fee >= 0),
  currency text not null default 'NGN',
  required_documents jsonb not null default '[]',
  witnesses_required integer not null default 0 check (witnesses_required >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notarytrack_services_tenant_idx on public.notarytrack_services (tenant_id);
alter table public.notarytrack_services enable row level security;

-- auth_user_id is null for a client the firm added itself, until that person
-- registers on the portal. Portal identities are never rows in public.users.
create table if not exists public.notarytrack_clients (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  auth_user_id uuid references auth.users(id) on delete set null,
  client_type text not null default 'individual' check (client_type in ('individual', 'company', 'representative')),
  full_name text not null,
  company_name text,
  company_registration_number text,
  email text not null,
  phone text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists notarytrack_clients_email_uq on public.notarytrack_clients (tenant_id, lower(email));
create unique index if not exists notarytrack_clients_auth_uq on public.notarytrack_clients (tenant_id, auth_user_id);
alter table public.notarytrack_clients enable row level security;

create table if not exists public.notarytrack_applications (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  reference text not null,
  client_id uuid not null references public.notarytrack_clients(id),
  service_id uuid not null references public.notarytrack_services(id),
  notary_id uuid references public.notarytrack_notary_profiles(id),
  status text not null default 'draft' check (status in (
    'draft', 'submitted', 'under_review', 'correction_required', 'approved', 'paid',
    'scheduled', 'awaiting_notary_action', 'awaiting_enr', 'completed', 'rejected', 'cancelled'
  )),
  status_reason text,
  -- Copied from the service so a later price change doesn't move it.
  fee numeric(12, 2) not null default 0 check (fee >= 0),
  currency text not null default 'NGN',
  fee_waived_reason text,
  fee_waived_by uuid references public.users(id) on delete set null,
  delivery_type text check (delivery_type in ('signed_original', 'scan')),
  notes text,
  created_by uuid references public.users(id) on delete set null,
  submitted_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists notarytrack_applications_reference_uq on public.notarytrack_applications (tenant_id, reference);
create index if not exists notarytrack_applications_status_idx on public.notarytrack_applications (tenant_id, status);
create index if not exists notarytrack_applications_client_idx on public.notarytrack_applications (client_id);
alter table public.notarytrack_applications enable row level security;

-- Never overwritten: a correction is a new version. UPDATE/DELETE revoked.
create table if not exists public.notarytrack_documents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  application_id uuid not null references public.notarytrack_applications(id) on delete cascade,
  kind text not null check (kind in ('original', 'identification', 'supporting', 'final')),
  version integer not null default 1 check (version > 0),
  storage_path text not null,
  filename text not null,
  mime_type text,
  size_bytes bigint,
  sha256 text not null,
  uploaded_by uuid references public.users(id) on delete set null,
  uploaded_by_client boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists notarytrack_documents_version_uq on public.notarytrack_documents (application_id, kind, filename, version);
alter table public.notarytrack_documents enable row level security;
revoke update, delete on public.notarytrack_documents from anon, authenticated, service_role;

create table if not exists public.notarytrack_signatories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  application_id uuid not null references public.notarytrack_applications(id) on delete cascade,
  full_name text not null,
  role text not null default 'signatory' check (role in ('signatory', 'witness')),
  email text,
  phone text,
  created_at timestamptz not null default now()
);
create index if not exists notarytrack_signatories_application_idx on public.notarytrack_signatories (application_id);
alter table public.notarytrack_signatories enable row level security;

-- Only the last four characters of an ID number are kept.
create table if not exists public.notarytrack_identity_checks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  application_id uuid not null references public.notarytrack_applications(id) on delete cascade,
  signatory_id uuid references public.notarytrack_signatories(id) on delete set null,
  id_type text not null check (id_type in ('passport', 'nin', 'drivers_licence', 'voters_card', 'other')),
  id_number_last4 text check (char_length(id_number_last4) <= 4),
  outcome text not null check (outcome in ('passed', 'failed')),
  notes text,
  checked_by uuid references public.users(id) on delete set null,
  checked_at timestamptz not null default now()
);
create index if not exists notarytrack_identity_checks_application_idx on public.notarytrack_identity_checks (application_id);
alter table public.notarytrack_identity_checks enable row level security;

create table if not exists public.notarytrack_appointments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  application_id uuid not null references public.notarytrack_applications(id) on delete cascade,
  notary_id uuid references public.notarytrack_notary_profiles(id),
  office text,
  requested_at timestamptz,
  confirmed_at timestamptz,
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'attended', 'no_show', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notarytrack_appointments_tenant_idx on public.notarytrack_appointments (tenant_id, confirmed_at);
alter table public.notarytrack_appointments enable row level security;

-- Money the firm received directly; FirmTrack never holds it. A reversal is
-- a new negative row pointing at the one it reverses. UPDATE/DELETE revoked.
create table if not exists public.notarytrack_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  application_id uuid not null references public.notarytrack_applications(id) on delete cascade,
  amount numeric(12, 2) not null,
  currency text not null default 'NGN',
  method text not null check (method in ('bank_transfer', 'cash', 'pos', 'cheque', 'other')),
  reference text,
  received_on date not null default current_date,
  reverses_id uuid references public.notarytrack_payments(id),
  reason text,
  recorded_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((reverses_id is null and amount > 0) or (reverses_id is not null and amount < 0 and reason is not null))
);
create index if not exists notarytrack_payments_application_idx on public.notarytrack_payments (application_id);
-- A payment can be reversed only once.
create unique index if not exists notarytrack_payments_reverses_uq on public.notarytrack_payments (reverses_id);
alter table public.notarytrack_payments enable row level security;
revoke update, delete on public.notarytrack_payments from anon, authenticated, service_role;

create table if not exists public.notarytrack_notarial_acts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  application_id uuid not null references public.notarytrack_applications(id) on delete cascade,
  notary_id uuid not null references public.notarytrack_notary_profiles(id),
  act_type text not null,
  performed_at timestamptz not null,
  enr_reference text,
  enr_confirmed_at timestamptz,
  enr_not_applicable_reason text,
  recorded_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists notarytrack_notarial_acts_application_idx on public.notarytrack_notarial_acts (application_id);
alter table public.notarytrack_notarial_acts enable row level security;

create table if not exists public.notarytrack_certificates (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  application_id uuid not null references public.notarytrack_applications(id) on delete cascade,
  certificate_number text not null,
  -- Goes in the QR code, so it must not be guessable.
  verification_token uuid not null default gen_random_uuid(),
  document_id uuid references public.notarytrack_documents(id),
  document_hash text not null,
  status text not null default 'valid' check (status in ('valid', 'withdrawn')),
  withdrawn_reason text,
  issued_by uuid references public.users(id) on delete set null,
  issued_at timestamptz not null default now()
);
create unique index if not exists notarytrack_certificates_number_uq on public.notarytrack_certificates (tenant_id, certificate_number);
create unique index if not exists notarytrack_certificates_token_uq on public.notarytrack_certificates (verification_token);
alter table public.notarytrack_certificates enable row level security;

-- Append-only. No foreign keys on the ids: the history must outlive what it
-- describes, and an actor can be staff (public.users) or a portal client.
create table if not exists public.notarytrack_audit_log (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  application_id uuid,
  entity_type text not null,
  entity_id uuid not null,
  actor_type text not null check (actor_type in ('staff', 'client', 'system')),
  actor_id uuid,
  event_type text not null,
  reason text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists notarytrack_audit_log_application_idx on public.notarytrack_audit_log (application_id, created_at);
alter table public.notarytrack_audit_log enable row level security;
revoke update, delete on public.notarytrack_audit_log from anon, authenticated, service_role;

-- Default prices, editable in the Creator Console pricing page.
insert into public.platform_module_pricing (module, tier, price, currency)
values
  ('notarytrack', 'basic', 2000, 'NGN'),
  ('notarytrack', 'standard', 2500, 'NGN'),
  ('notarytrack', 'elite', 4000, 'NGN')
on conflict (module, tier, currency) do nothing;

alter table public.subscriptions drop constraint if exists subscriptions_module_check;
alter table public.subscriptions add constraint subscriptions_module_check
  check (module in (
    'timetrack', 'movementtrack', 'tasktrack', 'billtrack', 'accounttrack',
    'doctrack', 'hrtrack', 'calentrack', 'admin', 'ai_support', 'aitrack',
    'assettrack', 'procuretrack', 'notarytrack'
  ));
