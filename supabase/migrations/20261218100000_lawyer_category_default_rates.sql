-- Gives each lawyer category a default hourly rate (Rate A, in naira) that is
-- filled in when a lawyer is added to that category and can be changed per
-- firm and per lawyer. Adds "Senior Associate" to the standard categories.
-- New firms get all of this at signup (src/lib/default-lawyer-categories.ts;
-- keep the two lists the same).
--
-- Safe to run more than once. Existing categories and lawyers are untouched,
-- and a default rate a firm has already set is never overwritten.

alter table public.lawyer_categories
  add column if not exists default_rate_ngn numeric(14, 2) check (default_rate_ngn is null or default_rate_ngn >= 0);

with standard(name, sort_order, rate) as (
  values
    ('Senior Partner', 1, 600000),
    ('Partner', 2, 500000),
    ('Senior Associate', 3, 400000),
    ('Associate', 4, 300000),
    ('Junior Associate', 5, 250000),
    ('Paralegal', 6, 100000),
    ('Time Keeper', 7, 100000)
)
insert into public.lawyer_categories (tenant_id, name, sort_order, is_default, default_rate_ngn)
select o.id, s.name, s.sort_order, true, s.rate
from public.organizations o
cross join standard s
where not exists (
  select 1 from public.lawyer_categories c
  where c.tenant_id = o.id and lower(c.name) = lower(s.name)
);

-- Put the standard ones in order, and fill in a default rate only where the
-- firm has none yet.
update public.lawyer_categories c
set sort_order = s.sort_order,
    default_rate_ngn = coalesce(c.default_rate_ngn, s.rate)
from (
  values
    ('senior partner', 1, 600000), ('partner', 2, 500000), ('senior associate', 3, 400000),
    ('associate', 4, 300000), ('junior associate', 5, 250000), ('paralegal', 6, 100000),
    ('time keeper', 7, 100000)
) as s(name, sort_order, rate)
where lower(c.name) = s.name;

-- Any other category a firm made itself goes after these.
update public.lawyer_categories
set sort_order = sort_order + 10
where lower(name) not in ('senior partner', 'partner', 'senior associate', 'associate', 'junior associate', 'paralegal', 'time keeper')
  and sort_order < 10;
