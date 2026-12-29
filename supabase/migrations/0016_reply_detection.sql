-- ────────────────────────────────────────────────────────────────────────────
-- F09 Reach: reply detection and sorting.
-- Replies arrive from Resend inbound, IMAP mailbox polling, or the signed reply
-- webhook. Every reply stops follow-ups for that lead: unsent drafts are
-- cancelled and the lead becomes 'replied' with a sorted category.
-- ────────────────────────────────────────────────────────────────────────────

alter table public.leads
  add column if not exists replied_at timestamptz,
  add column if not exists last_reply_at timestamptz,
  add column if not exists reply_category text,
  add column if not exists reply_needs_review boolean not null default false;

alter table public.leads
  drop constraint if exists leads_reply_category_check;
alter table public.leads
  add constraint leads_reply_category_check
  check (reply_category is null or reply_category in ('interested', 'not_interested', 'out_of_office'));

-- Store our own RFC Message-ID (and the recipient) so replies can be linked
-- back to the exact sent email through In-Reply-To / References headers.
alter table public.email_sends
  add column if not exists rfc_message_id text,
  add column if not exists to_email text;

create index if not exists email_sends_rfc_message_id_idx
  on public.email_sends(rfc_message_id) where rfc_message_id is not null;
create index if not exists email_sends_business_to_email_idx
  on public.email_sends(business_id, lower(to_email));

-- Follow-up drafts (and any other unsent draft for the lead) are cancelled on
-- a reply, so add an explicit 'cancelled' state.
alter table public.email_drafts
  drop constraint if exists email_drafts_status_check;
alter table public.email_drafts
  add constraint email_drafts_status_check
  check (status in ('pending_approval', 'held', 'approved', 'sending', 'sent', 'rejected', 'failed', 'cancelled'));

-- Reply mailbox (IMAP) settings. The password lives in
-- business_sending_credentials with the other provider secrets.
alter table public.businesses
  add column if not exists imap_enabled boolean not null default false,
  add column if not exists imap_host text,
  add column if not exists imap_port int,
  add column if not exists imap_security text,
  add column if not exists imap_username text,
  add column if not exists imap_mailbox text,
  add column if not exists imap_last_uid bigint,
  add column if not exists imap_uidvalidity bigint,
  add column if not exists imap_last_checked_at timestamptz,
  add column if not exists imap_last_error text;

alter table public.businesses
  drop constraint if exists businesses_imap_port_check;
alter table public.businesses
  add constraint businesses_imap_port_check
  check (imap_port is null or imap_port between 1 and 65535);

alter table public.businesses
  drop constraint if exists businesses_imap_security_check;
alter table public.businesses
  add constraint businesses_imap_security_check
  check (imap_security is null or imap_security in ('tls', 'starttls', 'none'));

alter table public.business_sending_credentials
  add column if not exists imap_password text;

create table if not exists public.lead_replies (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  provider text not null default 'webhook',
  message_id text,
  dedupe_key text not null,
  in_reply_to text,
  from_email text not null,
  to_email text,
  subject text,
  body_text text,
  snippet text,
  category text not null
    check (category in ('interested', 'not_interested', 'out_of_office')),
  category_source text not null default 'rules'
    check (category_source in ('rules', 'ai', 'fallback')),
  needs_review boolean not null default false,
  auto_submitted boolean not null default false,
  opt_out boolean not null default false,
  received_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create unique index if not exists lead_replies_business_dedupe_uq
  on public.lead_replies(business_id, dedupe_key);
create index if not exists lead_replies_business_received_idx
  on public.lead_replies(business_id, received_at desc);
create index if not exists lead_replies_lead_id_idx
  on public.lead_replies(lead_id);
create index if not exists lead_replies_business_category_idx
  on public.lead_replies(business_id, category, received_at desc);

alter table public.lead_replies enable row level security;
drop policy if exists "lead_replies_owner_select" on public.lead_replies;
create policy "lead_replies_owner_select" on public.lead_replies
  for select
  using (business_id in (select id from public.businesses where owner_id = auth.uid()));

revoke all on table public.lead_replies from anon, authenticated;
grant select on table public.lead_replies to authenticated;
grant all on table public.lead_replies to service_role;

-- Record one inbound reply atomically: insert the reply (deduped), mark the
-- lead as replied with its category, cancel every unsent draft for that lead,
-- and add explicit opt-outs to the suppression list. Called only by the
-- service role (webhooks, IMAP poller).
create or replace function public.record_lead_reply(
  p_business_id uuid,
  p_lead_id uuid,
  p_provider text,
  p_message_id text,
  p_dedupe_key text,
  p_in_reply_to text,
  p_from_email text,
  p_to_email text,
  p_subject text,
  p_body_text text,
  p_snippet text,
  p_category text,
  p_category_source text,
  p_needs_review boolean,
  p_auto_submitted boolean,
  p_opt_out boolean,
  p_received_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead_business uuid;
  v_reply_id uuid;
  v_existing_id uuid;
  v_cancelled int := 0;
  v_received timestamptz := coalesce(p_received_at, now());
begin
  if p_category not in ('interested', 'not_interested', 'out_of_office') then
    raise exception 'invalid_reply_category';
  end if;
  if p_dedupe_key is null or length(trim(p_dedupe_key)) = 0 then
    raise exception 'missing_dedupe_key';
  end if;

  select business_id into v_lead_business from public.leads where id = p_lead_id;
  if v_lead_business is null or v_lead_business <> p_business_id then
    raise exception 'lead_business_mismatch';
  end if;

  insert into public.lead_replies (
    business_id, lead_id, provider, message_id, dedupe_key, in_reply_to,
    from_email, to_email, subject, body_text, snippet, category,
    category_source, needs_review, auto_submitted, opt_out, received_at
  ) values (
    p_business_id, p_lead_id, coalesce(nullif(trim(p_provider), ''), 'webhook'),
    p_message_id, p_dedupe_key, p_in_reply_to, lower(trim(p_from_email)),
    p_to_email, p_subject, p_body_text, p_snippet, p_category,
    coalesce(nullif(trim(p_category_source), ''), 'rules'),
    coalesce(p_needs_review, false), coalesce(p_auto_submitted, false),
    coalesce(p_opt_out, false), v_received
  )
  on conflict (business_id, dedupe_key) do nothing
  returning id into v_reply_id;

  if v_reply_id is null then
    select id into v_existing_id
    from public.lead_replies
    where business_id = p_business_id and dedupe_key = p_dedupe_key
    limit 1;
    return jsonb_build_object('duplicate', true, 'reply_id', v_existing_id);
  end if;

  update public.leads
  set status = 'replied',
      reply_category = p_category,
      reply_needs_review = coalesce(p_needs_review, false),
      replied_at = coalesce(replied_at, v_received),
      last_reply_at = greatest(coalesce(last_reply_at, v_received), v_received),
      disqualifier_reason = null
  where id = p_lead_id;

  update public.email_drafts
  set status = 'cancelled',
      auto_approved = false,
      approval_required = true,
      hold_reason = 'stopped_on_reply',
      scheduled_at = null,
      approved_by = null,
      approved_at = null
  where business_id = p_business_id
    and lead_id = p_lead_id
    and status in ('pending_approval', 'held', 'approved', 'sending');
  get diagnostics v_cancelled = row_count;

  if coalesce(p_opt_out, false) then
    perform public.record_unsubscribe(
      p_business_id,
      lower(trim(p_from_email)),
      gen_random_uuid()::text,
      'reply_opt_out'
    );
  end if;

  return jsonb_build_object(
    'duplicate', false,
    'reply_id', v_reply_id,
    'cancelled_drafts', v_cancelled
  );
end;
$$;

revoke all on function public.record_lead_reply(
  uuid, uuid, text, text, text, text, text, text, text, text, text, text, text,
  boolean, boolean, boolean, timestamptz
) from public;
grant execute on function public.record_lead_reply(
  uuid, uuid, text, text, text, text, text, text, text, text, text, text, text,
  boolean, boolean, boolean, timestamptz
) to service_role;

-- Poll configured reply mailboxes every minute (same cron settings as 0013).
select cron.schedule(
  'reply-tick',
  '* * * * *',
  $$
  select net.http_post(
    url := current_setting('app.settings.project_url') || '/functions/v1/reply-tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
