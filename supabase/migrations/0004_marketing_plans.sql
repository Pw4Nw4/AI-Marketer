create table if not exists public.marketing_plans (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  icp_profile_id uuid references public.icp_profiles(id) on delete set null,
  version int not null default 1,
  title text,
  objectives jsonb default '[]'::jsonb,
  channels jsonb default '[]'::jsonb,
  content_pillars text[] default '{}',
  weekly_calendar jsonb default '[]'::jsonb,
  budget_estimate numeric(12, 2),
  markdown text,
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists marketing_plans_business_id_idx on public.marketing_plans(business_id);

create trigger marketing_plans_updated_at
  before update on public.marketing_plans
  for each row execute function public.set_updated_at();
