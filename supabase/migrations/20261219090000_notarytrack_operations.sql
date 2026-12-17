-- NotaryTrack operations: Notary availability, complaints and exceptions, a
-- tamper-evident audit log, retention rules and a public Notary directory.
-- Same access model as the first migration: RLS on, no policies, server
-- routes only.

------------------------------------------------------------------------
-- 1. Availability
------------------------------------------------------------------------
-- Weekly working hours in Lagos time. A Notary with no rows is not restricted.
create table if not exists public.notarytrack_availability (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  notary_id uuid not null references public.notarytrack_notary_profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = Sunday
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists notarytrack_availability_notary_idx on public.notarytrack_availability (notary_id);
alter table public.notarytrack_availability enable row level security;

create table if not exists public.notarytrack_time_off (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  notary_id uuid not null references public.notarytrack_notary_profiles(id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  reason text,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index if not exists notarytrack_time_off_notary_idx on public.notarytrack_time_off (notary_id, starts_on);
alter table public.notarytrack_time_off enable row level security;

-- A Notary cannot have two confirmed appointments within 30 minutes. The
-- booking route checks first for a friendly message; this makes it hold when
-- two bookings arrive at the same moment.
create or replace function public.notarytrack_no_double_booking() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'confirmed' and new.notary_id is not null and new.confirmed_at is not null then
    perform pg_advisory_xact_lock(hashtextextended(new.notary_id::text, 0));
    if exists (
      select 1 from public.notarytrack_appointments a
      where a.notary_id = new.notary_id and a.status = 'confirmed' and a.id <> new.id
        and a.confirmed_at > new.confirmed_at - interval '30 minutes'
        and a.confirmed_at < new.confirmed_at + interval '30 minutes'
    ) then
      raise exception 'The Notary is already booked within 30 minutes of that time' using errcode = '23P01';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists notarytrack_no_double_booking on public.notarytrack_appointments;
create trigger notarytrack_no_double_booking
  before insert or update of status, confirmed_at, notary_id on public.notarytrack_appointments
  for each row execute function public.notarytrack_no_double_booking();

------------------------------------------------------------------------
-- 2. Complaints and exceptions
------------------------------------------------------------------------
create table if not exists public.notarytrack_cases (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  reference text not null,
  application_id uuid references public.notarytrack_applications(id) on delete set null,
  kind text not null check (kind in ('complaint', 'exception')),
  category text,
  title text not null,
  description text,
  status text not null default 'open' check (status in ('open', 'investigating', 'resolved', 'dismissed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  source text not null default 'staff' check (source in ('staff', 'client')),
  raised_by_client_id uuid references public.notarytrack_clients(id) on delete set null,
  assigned_to uuid references public.users(id) on delete set null,
  resolution text,
  opened_by uuid references public.users(id) on delete set null,
  resolved_by uuid references public.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists notarytrack_cases_reference_uq on public.notarytrack_cases (tenant_id, reference);
create index if not exists notarytrack_cases_status_idx on public.notarytrack_cases (tenant_id, status);
create index if not exists notarytrack_cases_application_idx on public.notarytrack_cases (application_id);
alter table public.notarytrack_cases enable row level security;

-- Notes are never edited: the trail of what was done stays as written.
create table if not exists public.notarytrack_case_notes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.organizations(id) on delete cascade,
  case_id uuid not null references public.notarytrack_cases(id) on delete cascade,
  body text not null,
  author_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists notarytrack_case_notes_case_idx on public.notarytrack_case_notes (case_id, created_at);
alter table public.notarytrack_case_notes enable row level security;
revoke update, delete on public.notarytrack_case_notes from anon, authenticated, service_role;

------------------------------------------------------------------------
-- 3. Tamper-evident audit log
------------------------------------------------------------------------
-- Each entry stores the hash of the one before it for the same firm, so
-- changing, removing or slipping in an entry breaks the chain from that point.
alter table public.notarytrack_audit_log add column if not exists prev_hash text;
alter table public.notarytrack_audit_log add column if not exists row_hash text;

create table if not exists public.notarytrack_audit_heads (
  tenant_id uuid primary key references public.organizations(id) on delete cascade,
  last_hash text not null default '',
  entries integer not null default 0
);
alter table public.notarytrack_audit_heads enable row level security;
revoke update, delete on public.notarytrack_audit_heads from anon, authenticated;

create or replace function public.notarytrack_audit_hash(r public.notarytrack_audit_log, prev text) returns text
language sql stable set search_path = public as $$
  select encode(sha256(convert_to(concat_ws('|',
    r.tenant_id::text, r.id::text, coalesce(r.application_id::text, ''), r.entity_type, r.entity_id::text,
    r.actor_type, coalesce(r.actor_id::text, ''), r.event_type, coalesce(r.reason, ''), r.metadata::text,
    to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), prev
  ), 'UTF8')), 'hex')
$$;

-- Taking the firm's head row locks it, so entries are chained one at a time.
create or replace function public.notarytrack_audit_chain() returns trigger
language plpgsql security definer set search_path = public as $$
declare prev text;
begin
  insert into public.notarytrack_audit_heads (tenant_id) values (new.tenant_id) on conflict (tenant_id) do nothing;
  select last_hash into prev from public.notarytrack_audit_heads where tenant_id = new.tenant_id for update;
  new.prev_hash := prev;
  new.row_hash := public.notarytrack_audit_hash(new, prev);
  update public.notarytrack_audit_heads set last_hash = new.row_hash, entries = entries + 1 where tenant_id = new.tenant_id;
  return new;
end $$;

drop trigger if exists notarytrack_audit_chain on public.notarytrack_audit_log;
create trigger notarytrack_audit_chain
  before insert on public.notarytrack_audit_log
  for each row execute function public.notarytrack_audit_chain();

-- Chain what was written before this migration, oldest first.
do $$
declare t uuid; r record; prev text; n integer;
begin
  for t in select distinct tenant_id from public.notarytrack_audit_log where row_hash is null loop
    insert into public.notarytrack_audit_heads (tenant_id) values (t) on conflict (tenant_id) do nothing;
    select last_hash, entries into prev, n from public.notarytrack_audit_heads where tenant_id = t for update;
    for r in select id from public.notarytrack_audit_log where tenant_id = t and row_hash is null order by created_at, id loop
      update public.notarytrack_audit_log l
        set prev_hash = prev, row_hash = public.notarytrack_audit_hash(l, prev)
        where l.id = r.id
        returning l.row_hash into prev;
      n := n + 1;
    end loop;
    update public.notarytrack_audit_heads set last_hash = prev, entries = n where tenant_id = t;
  end loop;
end $$;

create unique index if not exists notarytrack_audit_log_chain_uq on public.notarytrack_audit_log (tenant_id, prev_hash);

-- Walks one firm's chain and says whether it is intact.
create or replace function public.notarytrack_verify_audit(p_tenant uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cur text := ''; r public.notarytrack_audit_log; checked integer := 0; total integer; head public.notarytrack_audit_heads;
begin
  select count(*) into total from public.notarytrack_audit_log where tenant_id = p_tenant;
  loop
    exit when checked > total;
    select * into r from public.notarytrack_audit_log where tenant_id = p_tenant and prev_hash = cur;
    exit when not found;
    if r.row_hash is distinct from public.notarytrack_audit_hash(r, cur) then
      return jsonb_build_object('ok', false, 'checked', checked, 'total', total, 'entry_id', r.id,
        'problem', 'An entry has been changed since it was written');
    end if;
    cur := r.row_hash;
    checked := checked + 1;
  end loop;
  select * into head from public.notarytrack_audit_heads where tenant_id = p_tenant;
  if checked <> total then
    return jsonb_build_object('ok', false, 'checked', checked, 'total', total,
      'problem', 'The chain is broken: some entries do not link to the ones before them');
  end if;
  if total > 0 and (head.tenant_id is null or head.last_hash is distinct from cur or head.entries <> total) then
    return jsonb_build_object('ok', false, 'checked', checked, 'total', total,
      'problem', 'Entries have been removed from the end of the log');
  end if;
  return jsonb_build_object('ok', true, 'checked', checked, 'total', total);
end $$;
revoke all on function public.notarytrack_verify_audit(uuid) from public, anon, authenticated;
grant execute on function public.notarytrack_verify_audit(uuid) to service_role;

------------------------------------------------------------------------
-- 4. Retention
------------------------------------------------------------------------
alter table public.notarytrack_settings add column if not exists retention_years integer
  check (retention_years is null or retention_years between 1 and 100);

-- Documents are append-only, so a purge only marks the file as removed.
alter table public.notarytrack_documents add column if not exists purged_at timestamptz;
grant update (purged_at) on public.notarytrack_documents to service_role;

------------------------------------------------------------------------
-- 5. Public directory
------------------------------------------------------------------------
alter table public.notarytrack_settings add column if not exists directory_enabled boolean not null default false;
alter table public.notarytrack_settings add column if not exists directory_intro text;
alter table public.notarytrack_notary_profiles add column if not exists listed_publicly boolean not null default false;
alter table public.notarytrack_notary_profiles add column if not exists public_bio text;
