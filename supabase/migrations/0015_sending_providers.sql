-- ────────────────────────────────────────────────────────────────────────────
-- F09 Reach: selectable sending providers (Resend, useSend, or SMTP).
-- Non-secret provider settings live on businesses. Secrets live in a separate
-- service-role-only table so they are never sent to the browser.
-- ────────────────────────────────────────────────────────────────────────────

alter table public.businesses
  add column if not exists email_provider text not null default 'resend',
  add column if not exists usesend_base_url text,
  add column if not exists smtp_host text,
  add column if not exists smtp_port int,
  add column if not exists smtp_security text,
  add column if not exists smtp_username text;

alter table public.businesses
  drop constraint if exists businesses_email_provider_check;
alter table public.businesses
  add constraint businesses_email_provider_check
  check (email_provider in ('resend', 'usesend', 'smtp'));

alter table public.businesses
  drop constraint if exists businesses_smtp_port_check;
alter table public.businesses
  add constraint businesses_smtp_port_check
  check (smtp_port is null or smtp_port between 1 and 65535);

alter table public.businesses
  drop constraint if exists businesses_smtp_security_check;
alter table public.businesses
  add constraint businesses_smtp_security_check
  check (smtp_security is null or smtp_security in ('starttls', 'tls', 'none'));

create table if not exists public.business_sending_credentials (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  usesend_api_key text,
  usesend_webhook_secret text,
  smtp_password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.business_sending_credentials enable row level security;
-- No policies on purpose: only the service role (send worker, settings API,
-- webhook handlers) can read or write credentials. The owner's browser never
-- receives these values.

revoke all on table public.business_sending_credentials from anon, authenticated;
grant all on table public.business_sending_credentials to service_role;

drop trigger if exists business_sending_credentials_updated_at on public.business_sending_credentials;
create trigger business_sending_credentials_updated_at
  before update on public.business_sending_credentials
  for each row execute function public.set_updated_at();
