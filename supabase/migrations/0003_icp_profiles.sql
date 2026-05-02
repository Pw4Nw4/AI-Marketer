create table if not exists public.icp_profiles (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  version int not null default 1,
  is_active boolean not null default true,
  persona_name text,
  firmographics jsonb default '{}'::jsonb,
  psychographics jsonb default '{}'::jsonb,
  disqualifiers jsonb default '{}'::jsonb,
  search_keywords text[] default '{}',
  target_titles text[] default '{}',
  generated_by text,
  raw_prompt text,
  created_at timestamptz default now()
);

create index if not exists icp_profiles_business_id_idx on public.icp_profiles(business_id);

-- At most one active ICP per business
create unique index if not exists icp_profiles_one_active_per_business
  on public.icp_profiles(business_id) where is_active = true;
