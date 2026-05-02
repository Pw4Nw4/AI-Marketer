create table if not exists public.agent_run_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_runs(id) on delete cascade,
  step_number int not null,
  role text not null check (role in ('assistant', 'tool_result', 'system', 'user')),
  message jsonb,
  tool_name text,
  tool_input jsonb,
  tool_output jsonb,
  latency_ms int,
  input_tokens int default 0,
  output_tokens int default 0,
  cache_read_tokens int default 0,
  cache_creation_tokens int default 0,
  created_at timestamptz default now()
);

create unique index if not exists agent_run_steps_run_step_uq
  on public.agent_run_steps(run_id, step_number);
create index if not exists agent_run_steps_run_id_idx on public.agent_run_steps(run_id);
