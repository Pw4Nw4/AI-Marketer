create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  website_url text,
  industry text,
  description text,
  value_propositions text[] default '{}',
  brand_voice jsonb default '{}'::jsonb,
  primary_offer text,
  pricing_model text,
  target_region text,
  timezone text default 'UTC',
  daily_agent_budget_usd numeric(10, 2) default 5.00,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists businesses_owner_id_idx on public.businesses(owner_id);

create trigger businesses_updated_at
  before update on public.businesses
  for each row execute function public.set_updated_at();

-- Helper: does the current user own this business?
create or replace function public.user_owns_business(b_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.businesses
    where id = b_id and owner_id = auth.uid()
  );
$$;
