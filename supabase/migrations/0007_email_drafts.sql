create table if not exists public.email_drafts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  sequence_id uuid references public.email_sequences(id) on delete set null,
  step_number int not null default 1,
  subject text not null,
  body_markdown text not null,
  body_html text not null,
  from_name text,
  from_email text,
  status text not null default 'pending_approval'
    check (status in ('pending_approval', 'approved', 'rejected', 'sent', 'failed')),
  approval_required boolean not null default true,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  scheduled_at timestamptz,
  generated_in_run uuid references public.agent_runs(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists email_drafts_business_id_idx on public.email_drafts(business_id);
create index if not exists email_drafts_lead_id_idx on public.email_drafts(lead_id);
create index if not exists email_drafts_status_scheduled_idx
  on public.email_drafts(status, scheduled_at) where status in ('approved', 'pending_approval');

create trigger email_drafts_updated_at
  before update on public.email_drafts
  for each row execute function public.set_updated_at();
