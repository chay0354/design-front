-- My Family (QA 22.12): children with no active room, and profiles removed from active management.
-- Written only by the server (design-back), never from the browser.
alter table public.petite_profiles add column if not exists family jsonb not null default '[]'::jsonb;
