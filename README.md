# F09 Reach

An autonomous AI marketing assistant. Tell it about your business — it builds your ideal customer profile, drafts a 12-week marketing plan, prospects matching companies on the web, and writes personalized cold emails for your one-click approval.

Built with **Next.js 15 (App Router) + TypeScript + Supabase (Postgres / Auth / Edge Functions) + Anthropic Claude (Opus 4.7 + Haiku 4.5)**.

> **Email sending is off.** The app finds leads and writes drafts; you review them and deliver them yourself. See [Turning email sending on](#turning-email-sending-on) for what has to change first.

## What's in the box

| Module | What it does |
|---|---|
| Onboarding + ICP | Guided business profile → AI-generated Ideal Customer Profile (versioned) |
| Marketing plan | 12-week plan with objectives, channels, content pillars, weekly calendar |
| Lead discovery | Autonomous agent loop that web-searches, scrapes, scores, and saves prospects |
| Email drafts | One personalized first email per lead, **reviewed and delivered by you** |
| Autopilot, sending, reply detection | Built, but **locked** until this server turns email sending on |

The agent is built around Claude tool use. It has 6 tools — `web_search`, `scrape_url`, `save_lead`, `score_lead_fit`, `draft_email`, `update_icp` — and **no `send_email` tool**.

## Architecture

```
Browser ── Next.js App Router ── Supabase (Postgres + Auth + RLS)
                │                         ▲
                ├── /api/icp/generate ──── Claude Opus 4.7 (cached system prompts)
                ├── /api/plan/generate ─── Claude Opus 4.7
                ├── /api/agent/start ──── inserts agent_runs, then starts working on it
                ├── /api/agent/tick ───── runs ONE Claude tool-use step
                ├── /api/drafts/[id]/approve  ─── human gate
                └── /api/webhooks/resend ── delivery / open / bounce events (signed only)

Supabase Edge Functions (cron):
  agent-tick  every 5 min  → advances scheduled runs (calls /api/agent/tick)
  send-tick   not scheduled → sending is off
  reply-tick  not scheduled → sending is off
```

The agent loop checkpoints state to `agent_run_steps` after every step, so a tick that runs out of its 50 s wall-clock budget simply yields and the next tick resumes.

## Prompt caching

Long, stable system prompts (`agent-master`, `icp-architect`, `plan-strategist`, `email-copywriter`) plus the rendered business + ICP context block are sent with `cache_control: { type: "ephemeral" }` for ~90% cost reduction on subsequent steps. See `src/lib/anthropic.ts` and `src/lib/prompts/`.

## Model routing

- **Claude Opus 4.7** — ICP generation, marketing plan, agent loop reasoning, email copywriting.
- **Claude Haiku 4.5** — `score_lead_fit` (called per-lead) and webhook event classification.

## Run it on your computer

You need Node 22.22.2 or newer (24.15+ on Node 24), a free Supabase project of its own, an Anthropic API key, and a Serper or Tavily key for web search.

### 1. Install

```bash
npm install
```

### 2. Fill in the settings

Copy `.env.local.example` to `.env.local` and fill it in. The Supabase values are in the dashboard under Project Settings → API Keys. Never commit this file or share the service role key.

### 3. Set up the database

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

### 4. Start the app

```bash
npm run dev
```

Open http://localhost:3000. Sign up → describe your business → generate ICP → generate plan → **Run agent**. The run page updates itself while the agent works. Supabase asks new users to confirm their email by default, so check your inbox after signing up.

If the app is stopped mid-run, the run keeps its progress. Continue it with:

```bash
curl -X POST http://localhost:3000/api/agent/tick \
  -H "authorization: Bearer $INTERNAL_AGENT_TICK_SECRET" \
  -H "content-type: application/json" -d '{}'
```

### Checks

```bash
npm test           # database rules, the sending lock, and the address guard
npm run typecheck
npm run build
```

After changing a migration, run `npm run db:types`.

## Deploy

1. **Vercel:** import the repo and set the same variables as `.env.local`, with `NEXT_PUBLIC_APP_URL` as the public address.
2. **Supabase function:** this resumes runs that hit the host's time limit.

   ```bash
   npx supabase functions deploy agent-tick
   npx supabase secrets set APP_URL=https://your-app.vercel.app INTERNAL_AGENT_TICK_SECRET=<same as Vercel>
   ```

3. **Cron:** the job does nothing until these exist. Run once in the Supabase SQL editor:

   ```sql
   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
   select vault.create_secret('<INTERNAL_AGENT_TICK_SECRET>', 'cron_secret');
   ```

4. In Supabase under Authentication → URL Configuration, add your public address.

## Host it yourself

`deploy/` runs the app with its own Supabase database and sign-in, without a Supabase cloud project. See [deploy/README.md](deploy/README.md).

## Turning email sending on

The server variable `EMAIL_SENDING_ENABLED` is the master switch. Unless it is exactly `true`:

- the send worker, Autopilot, and mailbox polling do nothing, even if they are called;
- approving a draft only marks it ready, with no send time, so it is **not** sent when sending is turned on later;
- Settings does not ask for mail server passwords, and the settings endpoint refuses to store them.

Before setting it to `true`:

- **Choose a provider that allows cold email.** Resend, useSend (Amazon SES), and Hostinger forbid it. Check the law where your recipients live (CAN-SPAM, GDPR/PECR, CASL).
- **Make the app reachable from the internet.** Unsubscribe links use `NEXT_PUBLIC_APP_URL`; on a private address they don't work for recipients.
- **Set the business mailing address and sender** in Settings. The safety checks refuse to send without them.
- **Schedule `send-tick`** (and `reply-tick` for mailbox polling) the way `0013_cron_jobs.sql` schedules `agent-tick`, every minute. When self-hosting, also map them in `deploy/gateway.conf.template` to `/api/send/tick` and `/api/replies/tick`.
- **For Resend,** set `RESEND_WEBHOOK_SECRET`. Unsigned events are refused.

What protects each email, once sending is on:

- `src/lib/email/pre-send.ts` rejects placeholders, foreign links, phone numbers, payment requests, fake replies, and missing addresses.
- Opt-outs, bounces, complaints, replies, the pause switch, and the daily limit are checked again right before sending. If a check can't be read, the email is not sent.
- A business uses either its own mail settings or the server's, never a mix, so the server's passwords can't be sent to an address typed into Settings. Addresses typed there must be on the public internet.

Known limits: an unsubscribe link is not signed, so someone who has one can opt out other addresses for that business. Opening the link opts out immediately, which some mail scanners do on their own. Mail passwords are stored unencrypted in a table only the server can read. Reply matching assumes everyone with an account on this server trusts each other.

## Database schema

12 tables, all RLS-scoped to `businesses.owner_id = auth.uid()`. Key tables:

- `businesses` — the operator's company profile
- `icp_profiles` — versioned ICPs (one active at a time)
- `marketing_plans` — versioned 12-week plans
- `leads` — prospects discovered by the agent (deduped on email/domain)
- `email_drafts` — pending_approval | held | approved | sending | sent | rejected | failed | cancelled
- `email_sends` — send records + delivery/open/click events
- `lead_replies` — replies received, sorted by category
- `business_sending_credentials` — mail passwords and keys; only the server can read it
- `agent_runs` + `agent_run_steps` — replayable agent state
- `unsubscribes` — CAN-SPAM do-not-email list, checked on approval and before sending

## Safety rails

- The agent has **no send tool**, and email sending is off (`EMAIL_SENDING_ENABLED`).
- `scrape_url` blocks `linkedin.com` and `facebook.com`; uses Mozilla Readability and a real user-agent.
- Per-business `daily_agent_budget_usd` cap (defaults to $5), checked before every agent turn against the last 24 hours of agent runs. The turn in progress can go slightly over, and generating an ICP or plan is not counted.
- `agent_runs.max_steps` caps the number of agent turns (40 for a normal run).

## Repository layout

```
src/
  app/                       # Next.js App Router (auth + app + api)
  components/                # UI (shadcn-style) + feature components
  lib/
    agent/loop.ts            # the tool-use orchestrator
    agent/tools-registry.ts  # tool dispatch
    anthropic.ts             # SDK + cache helpers + model routing
    prompts/system/          # cached system prompts
    autopilot.ts             # Autopilot readiness checks
    email/                   # providers, send worker, safety checks, replies
    tools/                   # per-tool implementations
    supabase/                # server + browser + admin clients
supabase/
  migrations/                # 0001 → 0016
  functions/agent-tick/      # cron driver for agent loop
  functions/send-tick/       # cron driver for the send worker (not scheduled)
  functions/reply-tick/      # cron driver for mailbox polling (not scheduled)
```
