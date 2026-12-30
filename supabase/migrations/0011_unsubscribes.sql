create table if not exists public.unsubscribes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  email text not null check (email = lower(email)),
  reason text,
  unsubscribed_at timestamptz default now(),
  token text unique
);

-- Plain columns (not lower(email)) so upserts can target it with on_conflict.
create unique index if not exists unsubscribes_business_email_uq
  on public.unsubscribes(business_id, email);

-- Helper to generate / fetch a stable unsubscribe token per (business, email).
create or replace function public.unsubscribe_token(b_id uuid, em text)
returns text
language plpgsql security definer
set search_path = public
as $$
declare
  t text;
begin
  select token into t from public.unsubscribes
  where business_id = b_id and lower(email) = lower(em) limit 1;
  if t is null then
    t := encode(gen_random_bytes(18), 'base64');
    -- We don't insert here; insertion happens when the user clicks unsubscribe.
  end if;
  return t;
end;
$$;
