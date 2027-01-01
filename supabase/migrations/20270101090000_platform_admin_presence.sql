-- Platform staff presence: the Creator Console pings every minute while it
-- is open, and the time of the last ping is kept here. "Online" means seen
-- within the last couple of minutes.
alter table public.platform_admins
  add column if not exists last_seen_at timestamptz;
