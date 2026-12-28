-- Client details that come across from a firm's previous system when its
-- client list is uploaded from Excel: the old client code, the billing
-- address and the city, state and country. All optional.
alter table public.clients add column if not exists client_code text;
alter table public.clients add column if not exists billing_address text;
alter table public.clients add column if not exists location text;

create index if not exists clients_tenant_client_code_idx on public.clients (tenant_id, client_code);
