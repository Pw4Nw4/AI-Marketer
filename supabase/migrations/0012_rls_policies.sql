-- ────────────────────────────────────────────────────────────────────────────
-- Row Level Security: every table is owner-scoped via businesses.owner_id.
-- Service-role connections bypass RLS automatically.
-- ────────────────────────────────────────────────────────────────────────────

-- businesses
alter table public.businesses enable row level security;
drop policy if exists "businesses_select_own" on public.businesses;
drop policy if exists "businesses_insert_own" on public.businesses;
drop policy if exists "businesses_update_own" on public.businesses;
drop policy if exists "businesses_delete_own" on public.businesses;
create policy "businesses_select_own" on public.businesses
  for select using (owner_id = auth.uid());
create policy "businesses_insert_own" on public.businesses
  for insert with check (owner_id = auth.uid());
create policy "businesses_update_own" on public.businesses
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "businesses_delete_own" on public.businesses
  for delete using (owner_id = auth.uid());

-- A reusable RLS expression: business_id belongs to current user
-- (Supabase RLS supports inline subqueries, no helper required.)

-- icp_profiles
alter table public.icp_profiles enable row level security;
drop policy if exists "icp_profiles_owner" on public.icp_profiles;
create policy "icp_profiles_owner" on public.icp_profiles
  for all
  using (business_id in (select id from public.businesses where owner_id = auth.uid()))
  with check (business_id in (select id from public.businesses where owner_id = auth.uid()));

-- marketing_plans
alter table public.marketing_plans enable row level security;
drop policy if exists "marketing_plans_owner" on public.marketing_plans;
create policy "marketing_plans_owner" on public.marketing_plans
  for all
  using (business_id in (select id from public.businesses where owner_id = auth.uid()))
  with check (business_id in (select id from public.businesses where owner_id = auth.uid()));

-- leads
alter table public.leads enable row level security;
drop policy if exists "leads_owner" on public.leads;
create policy "leads_owner" on public.leads
  for all
  using (business_id in (select id from public.businesses where owner_id = auth.uid()))
  with check (business_id in (select id from public.businesses where owner_id = auth.uid()));

-- email_sequences
alter table public.email_sequences enable row level security;
drop policy if exists "email_sequences_owner" on public.email_sequences;
create policy "email_sequences_owner" on public.email_sequences
  for all
  using (business_id in (select id from public.businesses where owner_id = auth.uid()))
  with check (business_id in (select id from public.businesses where owner_id = auth.uid()));

-- email_drafts
alter table public.email_drafts enable row level security;
drop policy if exists "email_drafts_owner" on public.email_drafts;
create policy "email_drafts_owner" on public.email_drafts
  for all
  using (business_id in (select id from public.businesses where owner_id = auth.uid()))
  with check (business_id in (select id from public.businesses where owner_id = auth.uid()));

-- email_sends
alter table public.email_sends enable row level security;
drop policy if exists "email_sends_owner_select" on public.email_sends;
create policy "email_sends_owner_select" on public.email_sends
  for select
  using (business_id in (select id from public.businesses where owner_id = auth.uid()));
-- inserts/updates only via service role (cron + webhooks)

-- agent_runs
alter table public.agent_runs enable row level security;
drop policy if exists "agent_runs_owner" on public.agent_runs;
create policy "agent_runs_owner" on public.agent_runs
  for all
  using (business_id in (select id from public.businesses where owner_id = auth.uid()))
  with check (business_id in (select id from public.businesses where owner_id = auth.uid()));

-- agent_run_steps (read-only for owner; writes via service role)
alter table public.agent_run_steps enable row level security;
drop policy if exists "agent_run_steps_owner_select" on public.agent_run_steps;
create policy "agent_run_steps_owner_select" on public.agent_run_steps
  for select
  using (
    run_id in (
      select r.id from public.agent_runs r
      join public.businesses b on b.id = r.business_id
      where b.owner_id = auth.uid()
    )
  );

-- unsubscribes
alter table public.unsubscribes enable row level security;
drop policy if exists "unsubscribes_owner_select" on public.unsubscribes;
create policy "unsubscribes_owner_select" on public.unsubscribes
  for select
  using (business_id in (select id from public.businesses where owner_id = auth.uid()));
-- inserts via service role (from /unsubscribe page) or anon via SECURITY DEFINER fn (future)

-- ────────────────────────────────────────────────────────────────────────────
-- Grants. RLS decides which rows a role sees; grants decide whether it can reach
-- the table at all. New Supabase projects no longer grant this automatically.
-- Signed-out visitors (anon) get nothing.
-- ────────────────────────────────────────────────────────────────────────────
grant select, insert, update, delete on
  public.businesses, public.icp_profiles, public.marketing_plans, public.leads,
  public.email_sequences, public.email_drafts, public.agent_runs
  to authenticated;
grant select on public.email_sends, public.agent_run_steps, public.unsubscribes to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
