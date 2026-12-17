-- Gives every firm the standard lawyer categories, most senior first. New
-- firms get them at signup (src/lib/default-lawyer-categories.ts; keep the
-- two lists the same).
--
-- Safe to run more than once. A category a firm already has is kept (so no
-- lawyer or rate pointing at it is touched) and only moved into this order;
-- any other category the firm has, such as "Senior Associate", is kept and
-- listed after these.

with standard(name, sort_order) as (
  values
    ('Senior Partner', 1),
    ('Partner', 2),
    ('Associate', 3),
    ('Junior Associate', 4),
    ('Paralegal', 5),
    ('Time Keeper', 6)
)
insert into public.lawyer_categories (tenant_id, name, sort_order, is_default)
select o.id, s.name, s.sort_order, true
from public.organizations o
cross join standard s
where not exists (
  select 1 from public.lawyer_categories c
  where c.tenant_id = o.id and lower(c.name) = lower(s.name)
);

-- Put the standard ones in order and any older extras after them.
update public.lawyer_categories c
set sort_order = s.sort_order
from (
  values
    ('senior partner', 1), ('partner', 2), ('associate', 3),
    ('junior associate', 4), ('paralegal', 5), ('time keeper', 6)
) as s(name, sort_order)
where lower(c.name) = s.name and c.sort_order <> s.sort_order;

update public.lawyer_categories
set sort_order = sort_order + 10
where lower(name) not in ('senior partner', 'partner', 'associate', 'junior associate', 'paralegal', 'time keeper')
  and sort_order < 10;
