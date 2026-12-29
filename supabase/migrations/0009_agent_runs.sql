create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  triggered_by text not null check (triggered_by in ('cron', 'user', 'onboarding')),
  triggered_user_id uuid references auth.users(id) on delete set null,
  goal text,
  input jsonb default '{}'::jsonb,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'running', 'complete', 'failed', 'cancelled')),
  stop_reason text,
  step_count int not null default 0,
  max_steps int not null default 30,
  total_input_tokens int not null default 0,
  total_output_tokens int not null default 0,
  total_cache_read_tokens int not null default 0,
  total_cache_write_tokens int not null default 0,
  cost_usd numeric(10, 4) not null default 0,
  started_at timestamptz,
  ended_at timestamptz,
  error jsonb,
  locked_until timestamptz, -- lease held by whichever tick is advancing this run
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists agent_runs_business_id_idx on public.agent_runs(business_id);
create index if not exists agent_runs_status_idx on public.agent_runs(status)
  where status in ('scheduled', 'running');

create trigger agent_runs_updated_at
  before update on public.agent_runs
  for each row execute function public.set_updated_at();

-- Add the FKs from leads and email_drafts now that agent_runs exists
alter table public.leads
  drop constraint if exists leads_discovered_in_run_fkey;
alter table public.leads
  add constraint leads_discovered_in_run_fkey
  foreign key (discovered_in_run) references public.agent_runs(id) on delete set null;
alter table public.email_drafts
  drop constraint if exists email_drafts_generated_in_run_fkey;
alter table public.email_drafts
  add constraint email_drafts_generated_in_run_fkey
  foreign key (generated_in_run) references public.agent_runs(id) on delete set null;
