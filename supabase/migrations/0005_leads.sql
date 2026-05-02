create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  icp_profile_id uuid references public.icp_profiles(id) on delete set null,
  company_name text,
  company_domain text,
  contact_name text,
  contact_title text,
  contact_email text,
  contact_linkedin text,
  source text,
  source_url text,
  evidence jsonb default '{}'::jsonb,
  fit_score int check (fit_score is null or (fit_score >= 0 and fit_score <= 100)),
  fit_reasoning text,
  status text not null default 'new'
    check (status in ('new', 'qualified', 'contacted', 'replied', 'disqualified')),
  disqualifier_reason text,
  discovered_in_run uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists leads_business_id_idx on public.leads(business_id);
create index if not exists leads_business_id_status_idx on public.leads(business_id, status);
create index if not exists leads_business_id_fit_score_idx
  on public.leads(business_id, fit_score desc nulls last);
create unique index if not exists leads_business_email_uq
  on public.leads(business_id, lower(contact_email))
  where contact_email is not null;
create unique index if not exists leads_business_domain_uq
  on public.leads(business_id, lower(company_domain))
  where company_domain is not null;

create trigger leads_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();
