# AI Marketer

An autonomous AI marketing assistant. Tell it about your business — it builds your ideal customer profile, drafts a 12-week marketing plan, prospects matching companies on the web, and writes personalized cold emails for your one-click approval.

Built with **Next.js 15 (App Router) + TypeScript + Supabase (Postgres / Auth / Edge Functions) + Anthropic Claude (Opus 4.7 + Haiku 4.5) + Resend**.

## What's in the box

| Module | What it does |
|---|---|
| Onboarding + ICP | Guided business profile → AI-generated Ideal Customer Profile (versioned) |
| Marketing plan | 12-week plan with objectives, channels, content pillars, weekly calendar |
| Lead discovery | Autonomous agent loop that web-searches, scrapes, scores, and saves prospects |
| Email drafts | Personalized cold emails per lead, **human approval required before send** |
| Resend dispatch | Approved drafts sent via Resend, with unsubscribe + bounce handling |

The agent is built around Claude tool use. It has 7 tools — `web_search`, `scrape_url`, `save_lead`, `score_lead_fit`, `draft_email`, `queue_email`, `update_icp` — and **no `send_email` tool**. Sending only happens via a separate cron-driven Edge Function after a human flips a draft to `approved`.

## Architecture

```
Browser ── Next.js App Router ── Supabase (Postgres + Auth + RLS)
                │                         ▲
                ├── /api/icp/generate ──── Claude Opus 4.7 (cached system prompts)
                ├── /api/plan/generate ─── Claude Opus 4.7
                ├── /api/agent/start ──── inserts agent_runs (status='scheduled')
                ├── /api/agent/tick ───── runs ONE Claude tool-use step
                ├── /api/drafts/[id]/approve  ─── human gate
                └── /api/webhooks/resend ── delivery / open / bounce events

Supabase Edge Functions (cron):
  agent-tick  every 5 min  → advances scheduled runs (calls /api/agent/tick)
  send-tick   every 1 min  → picks email_drafts.status='approved' → Resend
```

The agent loop checkpoints state to `agent_run_steps` after every step, so a tick that runs out of its 50 s wall-clock budget simply yields and the next tick resumes.

## Prompt caching

Long, stable system prompts (`agent-master`, `icp-architect`, `plan-strategist`, `email-copywriter`) plus the rendered business + ICP context block are sent with `cache_control: { type: "ephemeral" }` for ~90% cost reduction on subsequent steps. See `src/lib/anthropic.ts` and `src/lib/prompts/`.

## Model routing

- **Claude Opus 4.7** — ICP generation, marketing plan, agent loop reasoning, email copywriting.
- **Claude Haiku 4.5** — `score_lead_fit` (called per-lead) and webhook event classification.

## Local development

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment

```bash
cp .env.local.example .env.local
# Fill in:
#   ANTHROPIC_API_KEY
#   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
#   SERPER_API_KEY  (or TAVILY_API_KEY)
#   RESEND_API_KEY  (only needed for actual sending)
#   INTERNAL_AGENT_TICK_SECRET — long random string
```

### 3. Start Supabase locally

```bash
supabase start
supabase db reset    # applies all migrations in supabase/migrations/
```

### 4. Run the app

```bash
pnpm dev
```

Open http://localhost:3000. Sign up → fill in business → generate ICP → generate plan → click **Run agent**.

### 5. Drive the agent loop locally

The cron is run by Supabase pg_cron in production. Locally, drive it manually:

```bash
curl -X POST http://localhost:3000/api/agent/tick \
  -H "authorization: Bearer $INTERNAL_AGENT_TICK_SECRET" \
  -H "content-type: application/json" -d '{}'
```

Repeat the call to advance the run step-by-step. Watch progress at `/runs/<id>`.

## Deploy

### Supabase

```bash
supabase link --project-ref <your-ref>
supabase db push
supabase functions deploy agent-tick
supabase functions deploy send-tick
```

Set Edge Function secrets:

```bash
supabase secrets set \
  APP_URL=https://your-app.vercel.app \
  INTERNAL_AGENT_TICK_SECRET=<same-as-Vercel> \
  RESEND_API_KEY=re_... \
  DEFAULT_FROM_EMAIL=hello@yourdomain.com \
  DEFAULT_FROM_NAME="Your Brand"
```

Configure pg_cron settings (used by `0013_cron_jobs.sql`):

```sql
alter database postgres set "app.settings.project_url" = 'https://<ref>.supabase.co';
alter database postgres set "app.settings.cron_secret" = '<INTERNAL_AGENT_TICK_SECRET>';
```

### Vercel

Push the repo, import, and set the same env vars. Add a custom domain so Resend can verify your sending domain.

## Database schema

11 tables, all RLS-scoped to `businesses.owner_id = auth.uid()`. Key tables:

- `businesses` — the operator's company profile
- `icp_profiles` — versioned ICPs (one active at a time)
- `marketing_plans` — versioned 12-week plans
- `leads` — prospects discovered by the agent (deduped on email/domain)
- `email_drafts` — pending_approval | approved | rejected | sent | failed
- `email_sends` — Resend send records + delivery/open/click events
- `agent_runs` + `agent_run_steps` — replayable agent state
- `unsubscribes` — CAN-SPAM honor list, checked by `send-tick`

## Safety rails

- The agent has **no send tool**. Sending only happens after human approval.
- Every outbound email includes a working unsubscribe link; `send-tick` blocks any draft addressed to an unsubscribed email.
- `scrape_url` blocks `linkedin.com` and `facebook.com`; uses Mozilla Readability and a real user-agent.
- Per-business `daily_agent_budget_usd` cap (defaults to $5).
- `agent_runs.max_steps` defaults to 30.

## Repository layout

See `/root/.claude/plans/i-want-to-build-validated-peach.md` for the full plan and rationale.

```
src/
  app/                       # Next.js App Router (auth + app + api)
  components/                # UI (shadcn-style) + feature components
  lib/
    agent/loop.ts            # the tool-use orchestrator
    agent/tools-registry.ts  # tool dispatch
    anthropic.ts             # SDK + cache helpers + model routing
    prompts/system/          # cached system prompts
    tools/                   # per-tool implementations
    supabase/                # server + browser + admin clients
supabase/
  migrations/                # 0001 → 0013
  functions/agent-tick/      # cron driver for agent loop
  functions/send-tick/       # cron driver for Resend dispatch
```
