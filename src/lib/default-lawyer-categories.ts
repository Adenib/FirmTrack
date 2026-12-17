// The lawyer categories every firm starts with, most senior first. Kept in
// sync by hand with supabase/migrations/20261217100000_lawyer_categories_populate.sql
// (migrations are pure SQL, so there is no shared import).
export const DEFAULT_LAWYER_CATEGORIES = [
  'Senior Partner',
  'Partner',
  'Associate',
  'Junior Associate',
  'Paralegal',
  'Time Keeper',
]
