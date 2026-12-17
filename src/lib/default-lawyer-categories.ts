// The lawyer categories every firm starts with, most senior first, each with
// a default hourly rate (Rate A, in naira) that a firm can change. Kept in
// sync by hand with supabase/migrations/20261218100000_lawyer_category_default_rates.sql
// (migrations are pure SQL, so there is no shared import).
export const DEFAULT_LAWYER_CATEGORIES = [
  { name: 'Senior Partner', rate: 600000 },
  { name: 'Partner', rate: 500000 },
  { name: 'Senior Associate', rate: 400000 },
  { name: 'Associate', rate: 300000 },
  { name: 'Junior Associate', rate: 250000 },
  { name: 'Paralegal', rate: 100000 },
  { name: 'Time Keeper', rate: 100000 },
]
