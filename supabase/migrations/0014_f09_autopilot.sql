-- ────────────────────────────────────────────────────────────────────────────
-- F09 Reach: autopilot sending, review holds, and suppression helpers.
-- Autopilot is opt-in. Manual approval stays the default until the operator
-- turns it on in Settings.
-- ────────────────────────────────────────────────────────────────────────────

alter table public.businesses
  add column if not exists autopilot_enabled boolean not null default false,
  add column if not exists sending_paused boolean not null default false,
  add column if not exists autopilot_daily_email_limit int not null default 20,
  add column if not exists autopilot_min_fit_score int not null default 70,
  add column if not exists autopilot_last_run_at timestamptz,
  add column if not exists mailing_address text,
  add column if not exists sender_name text,
  add column if not exists sender_email text,
  add column if not exists allowed_link_domains text[] not null default '{}';

alter table public.businesses
  drop constraint if exists businesses_autopilot_daily_email_limit_check;
alter table public.businesses
  add constraint businesses_autopilot_daily_email_limit_check
  check (autopilot_daily_email_limit between 1 and 200);

alter table public.businesses
  drop constraint if exists businesses_autopilot_min_fit_score_check;
alter table public.businesses
  add constraint businesses_autopilot_min_fit_score_check
  check (autopilot_min_fit_score between 0 and 100);

alter table public.email_drafts
  add column if not exists auto_approved boolean not null default false,
  add column if not exists hold_reason text;

alter table public.email_drafts
  drop constraint if exists email_drafts_status_check;
alter table public.email_drafts
  add constraint email_drafts_status_check
  check (status in ('pending_approval', 'held', 'approved', 'sending', 'sent', 'rejected', 'failed'));

-- Faster daily-limit counts and send-worker claims.
create index if not exists email_sends_business_sent_at_idx
  on public.email_sends(business_id, sent_at desc);
create index if not exists email_drafts_due_idx
  on public.email_drafts(status, scheduled_at) where status = 'approved';

-- Record an opt-out by (business, email). Used by the public unsubscribe page,
-- one-click List-Unsubscribe POSTs, and bounce/complaint suppression. Those all run on the
-- server, so only the service role may call it.
create or replace function public.record_unsubscribe(
  p_business_id uuid,
  p_email text,
  p_token text,
  p_reason text default 'user_unsubscribe'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if length(v_email) < 3 or length(v_email) > 320 or position('@' in v_email) < 2 then
    raise exception 'invalid_email';
  end if;
  if not exists (select 1 from public.businesses where id = p_business_id) then
    raise exception 'business_not_found';
  end if;

  select id into v_id
  from public.unsubscribes
  where business_id = p_business_id and lower(email) = v_email
  limit 1;

  if v_id is null then
    insert into public.unsubscribes (business_id, email, token, reason)
    values (p_business_id, v_email, p_token, coalesce(p_reason, 'user_unsubscribe'));
  else
    update public.unsubscribes
    set reason = coalesce(p_reason, reason),
        unsubscribed_at = now()
    where id = v_id;
  end if;
end;
$$;

revoke all on function public.record_unsubscribe(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.record_unsubscribe(uuid, text, text, text) to service_role;

-- From 0011: it reveals whether an address has opted out, so visitors must not call it either.
revoke all on function public.unsubscribe_token(uuid, text) from public, anon, authenticated;
