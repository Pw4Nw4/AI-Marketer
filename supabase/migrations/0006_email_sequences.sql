create table if not exists public.email_sequences (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  description text,
  steps jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists email_sequences_business_id_idx on public.email_sequences(business_id);

create trigger email_sequences_updated_at
  before update on public.email_sequences
  for each row execute function public.set_updated_at();
