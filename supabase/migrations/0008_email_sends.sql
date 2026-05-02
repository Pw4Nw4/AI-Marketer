create table if not exists public.email_sends (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.email_drafts(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  provider text not null default 'resend',
  provider_message_id text unique,
  status text not null default 'sent'
    check (status in ('sent', 'delivered', 'opened', 'clicked', 'bounced', 'complained', 'failed')),
  sent_at timestamptz default now(),
  delivered_at timestamptz,
  opened_at timestamptz,
  clicked_at timestamptz,
  bounced_at timestamptz,
  complained_at timestamptz,
  error jsonb,
  created_at timestamptz default now()
);

create index if not exists email_sends_business_id_idx on public.email_sends(business_id);
create index if not exists email_sends_lead_id_idx on public.email_sends(lead_id);
