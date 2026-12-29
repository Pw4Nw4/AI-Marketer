# F09 Reach

F09 Reach is an autonomous AI marketer for B2B outreach. Tell it about your business and it builds your ideal customer profile and a 12-week marketing plan. It then finds matching companies on the web, reads their websites, scores fit, writes short personal first-touch emails, and — when you turn on **Autopilot** — sends them automatically inside safety controls and a daily limit. It also watches for replies, sorts them, and stops follow-ups when a prospect answers.

Built with **Next.js 15 (App Router) + TypeScript + Supabase (Postgres / Auth / Edge Functions / pg_cron) + Anthropic Claude**, and your choice of **Resend, useSend, or SMTP** for sending.

## What it does

| Module | What it does |
|---|---|
| Onboarding + ICP | Guided business profile → AI-generated Ideal Customer Profile |
| Marketing plan | 12-week plan with objectives, channels, content pillars, and weekly calendar |
| Lead discovery | Agent loop that searches the web, reads company sites, saves matching companies, and scores fit |
| Personal email drafts | One short, evidence-based first-touch email per qualified lead |
| Pre-send safety gate | Deterministic checks for placeholders, banned phrases, foreign links, phone numbers, payment requests, length, sender, and mailing address |
| Autopilot | Schedules one prospecting run per day, auto-approves compliant drafts, and queues them for sending |
| Send worker | Claims approved drafts, applies opt-outs and daily limits, adds an unsubscribe footer and physical address, and sends via Resend, useSend, or SMTP |
| Reply detection | Reads replies from Resend inbound, an IMAP mailbox, or a signed reply webhook. Sorts each reply as interested, not interested, or out of office, and cancels every unsent draft for that lead |
| Suppression | Unsubscribe page, one-click `List-Unsubscribe`, reply opt-outs, and bounce/complaint suppression from the Resend or useSend webhook |

## Two sending modes

**Manual approval is the default.** Every draft waits in the Drafts queue until you approve it.

**Autopilot is opt-in.** Turn it on in **Settings → Autopilot & sending**. F09 Reach then:

1. Starts one prospecting run per day (the `agent-tick` schedule checks every 5 minutes and starts a run when one is due).
2. Writes a first-touch email for each qualified lead.
3. Runs the deterministic pre-send gate.
4. Auto-approves and queues drafts that pass, then the send worker sends them within the daily limit.
5. Marks drafts that fail a check as **Held** for your review.

Before Autopilot can be turned on, the readiness checklist in Settings must pass:

- An active ideal customer profile
- A business mailing address (added to every email footer)
- A usable sender email — `sender_email` in Settings or `DEFAULT_FROM_EMAIL`; not an `@example.com` address
- An email provider ready: **Resend** (`RESEND_API_KEY`), **useSend** (API key and URL saved in Settings or env), or **SMTP** (host, port, and login saved in Settings or env)
- `SERPER_API_KEY` or `TAVILY_API_KEY` set on the Next.js server

**Turning Autopilot off** immediately returns unsent auto-approved drafts to the review queue. **Pause everything** stops new runs and holds queued emails until you resume.

## How replies are detected and stopped

A reply can arrive three ways:

- **Resend inbound:** add the MX record Resend shows for your receiving domain and subscribe the Resend webhook to `email.received`.
- **IMAP mailbox polling:** enable **Reply detection** in Settings and enter the mailbox details (recommended for SMTP mailboxes). The `reply-tick` schedule calls `/api/replies/tick` every minute.
- **Signed reply webhook:** POST to `/api/webhooks/replies` with `REPLY_WEBHOOK_SECRET` set. Generic, Postmark inbound, and SendGrid Inbound Parse shapes are normalized.

When a reply matches a contacted lead (by `In-Reply-To` / `References` against our Message-ID, or by sender and receiving address), F09 Reach:

1. Stores it in `lead_replies` (deduped by Message-ID).
2. Sorts it as **interested**, **not interested** (declines, opt-outs, wrong-person, “not now”), or **out of office** (automatic replies, leave, delayed-response notices). Clear keyword rules run first. The cheap Claude model sorts ambiguous text. If neither is available, the reply goes to Interested with a **Check category** flag.
3. Sets the lead to `replied` and cancels every unsent draft (`pending_approval`, `held`, `approved`) for that lead. The send worker checks the lead again right before sending, so queued follow-ups stop too.
4. Adds explicit opt-outs (“unsubscribe”, “remove me”, “stop emailing”, “do not contact”) to the suppression list.

The first IMAP check looks back 7 days; later checks read only newer UIDs. There is no automatic follow-up sequence generator yet, but this stop rule covers any follow-up drafts present in the queue.

## How an automatic run flows

```
pg_cron (every 5 min) → Edge Function agent-tick → POST /api/agent/tick
  ├─ picks the oldest scheduled/running run
  ├─ if none exists, schedules a run for the next Autopilot business that is due
  │   (active ICP, not paused, no run in the last ~24 hours)
  └─ advances the run for up to 45 seconds with Claude tool use:
       web_search → scrape_url → save_lead → score_lead_fit → draft_email
         └─ draft_email: writes copy, runs the safety gate, then
              Autopilot on  → approved + queued (or held for review)
              Autopilot off → pending approval

pg_cron (every 1 min) → Edge Function send-tick → POST /api/send/tick
  └─ send worker:
       pause check → Autopilot-off rollback → 24h daily limit → atomic claim
       → lead/suppression/duplicate checks → safety gate → compose footer
       → provider: Resend, useSend, or SMTP (HTML + text + List-Unsubscribe headers + Message-ID)
       → email_sends + status='sent'

Reply paths (Resend email.received webhook, reply-tick → IMAP, POST /api/webhooks/replies)
  └─ match reply → classify (rules → Claude → fallback) → record_lead_reply
       → lead status='replied' + category, unsent drafts cancelled, reply opt-out suppressed
```

The Edge Functions (`agent-tick`, `send-tick`, `reply-tick`) are thin cron drivers. All logic lives in the Next.js app so it has one implementation and is typechecked.

## Safety and compliance

- **No send tool for the agent.** The model can only write drafts. Sending happens in the separate send worker.
- **Deterministic pre-send gate** (no model involved) rejects unfilled placeholders, HTML, banned phrases, fake `Re:`/`Fwd:` subjects, bodies over 2,000 characters, more than two links, links to domains that are not allowed, phone numbers, payment/money requests, placeholder sender addresses, invalid recipients, and missing mailing addresses. See `src/lib/email/pre-send.ts`.
- **Allowed link domains:** your sender domain, your website domain, the recipient's company domain, and anything you list in Settings → Allowed link domains. Everything else is rejected or held.
- **Daily email limit:** 20 emails per rolling 24 hours by default (configurable 1–200 per business). Applies to manual and automatic sends.
- **Daily agent budget:** existing `daily_agent_budget_usd` is now enforced across all runs in a rolling 24-hour window ($5 default). A run stops with `daily_budget_reached` when the cap is hit.
- **Suppression list:** opt-outs are permanent. Hard bounces and spam complaints from the Resend or useSend webhook are added automatically. SMTP does not report delivery events, so review bounces in that mailbox and add them to your process. Suppressed recipients are never emailed again.
- **Footer and headers:** every outgoing email includes the business mailing address, an unsubscribe link, and `List-Unsubscribe` / `List-Unsubscribe-Post` headers. One-click unsubscribe is handled by `POST /api/unsubscribe`.
- **No duplicate first-touch emails:** `draft_email` refuses a second draft for a lead, and the send worker refuses a send if the lead is already contacted or has a prior non-failed send. Drafts are claimed atomically (`approved → sending`) so overlapping ticks cannot send the same draft twice.
- **Reply stop:** any detected reply sets the lead to `replied`, cancels all unsent drafts for that lead, and blocks new drafts. The send worker checks the lead again right before it calls the provider.
- **Kill switch:** "Pause everything" stops new runs and holds queued emails. Turning Autopilot off returns unsent auto-approved drafts to review.
- **You are the sender.** Cold email is legal in many places when done correctly, but laws differ (CAN-SPAM in the US, GDPR/PECR in the EU/UK, CASL in Canada). Use a dedicated, warmed sending domain with SPF, DKIM, and DMARC. Add real opt-out handling. This is not legal advice.

## Local development

### 1. Install dependencies

```bash
npm install --legacy-peer-deps
```

`--legacy-peer-deps` avoids a peer conflict between the pinned React 19 release candidate and `react-markdown`.

### 2. Configure environment

```bash
cp .env.local.example .env.local
```

Fill in:

- `ANTHROPIC_API_KEY`
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `SERPER_API_KEY` **or** `TAVILY_API_KEY` (lead search)
- `DEFAULT_FROM_EMAIL` — fallback sender address (not `@example.com`); or set a sender per business in Settings
- `DEFAULT_FROM_NAME` — defaults to `F09 Reach`
- `NEXT_PUBLIC_APP_URL` — e.g. `http://localhost:3000`
- `INTERNAL_AGENT_TICK_SECRET` — a long random string shared with the cron functions

Then choose an email provider in **Settings → Autopilot & sending** (or set its variables on the Next.js server):

- **Resend:** `RESEND_API_KEY` and, for delivery events, `RESEND_WEBHOOK_SECRET`
- **useSend:** API key and URL saved in Settings, or `USESEND_API_KEY`, optional `USESEND_BASE_URL`, `USESEND_WEBHOOK_SECRET`. The URL defaults to `https://app.usesend.com`.
- **SMTP:** host, port, encryption, username, and password saved in Settings, or `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USERNAME`, `SMTP_PASSWORD`

Optional reply detection:

- `REPLY_WEBHOOK_SECRET` — shared secret for `POST /api/webhooks/replies`
- `IMAP_HOST`, `IMAP_PORT`, `IMAP_SECURITY` (`tls`, `starttls`, `none`), `IMAP_USERNAME`, `IMAP_PASSWORD` — server fallback for mailbox polling; enable reply detection in Settings to turn it on

Provider secrets entered in Settings are stored in `business_sending_credentials`. Only the server's service-role key can read that table; the browser never receives those values. Leave a saved secret field blank to keep the current value.

Models can be overridden with `ANTHROPIC_MODEL_PRIMARY` (default `claude-opus-4-7`) and `ANTHROPIC_MODEL_CHEAP` (default `claude-haiku-4-5`).

### 3. Start Supabase

```bash
supabase start
supabase db reset    # applies migrations 0001 → 0016
```

### 4. Run the app

```bash
npm run dev
```

Open http://localhost:3000. Sign up → fill in your business (including mailing address) → generate ICP → generate and activate plan. In Settings, finish the Autopilot readiness checklist and turn Autopilot on.

### 5. Drive the workers locally

Supabase `pg_cron` runs the Edge Functions in production. Locally, call the Next.js endpoints directly:

```bash
# Advance one agent run (or schedule a due Autopilot run if none is active)
curl -X POST http://localhost:3000/api/agent/tick \
  -H "authorization: Bearer $INTERNAL_AGENT_TICK_SECRET" \
  -H "content-type: application/json" -d '{}'

# Send due approved drafts
curl -X POST http://localhost:3000/api/send/tick \
  -H "authorization: Bearer $INTERNAL_AGENT_TICK_SECRET" \
  -H "content-type: application/json" -d '{}'

# Poll IMAP reply mailboxes for replies
curl -X POST http://localhost:3000/api/replies/tick \
  -H "authorization: Bearer $INTERNAL_AGENT_TICK_SECRET" \
  -H "content-type: application/json" -d '{}'
```

Repeat the agent tick to advance a run step by step and watch progress at `/runs/<id>`.

### Checks

```bash
npm run typecheck
npm run build
```

`next build` compiles without secrets. The app needs the required environment variables at runtime; the landing page renders, and login and signup show a setup notice, until Supabase is connected.

## Deploy

### Supabase

```bash
supabase link --project-ref <your-ref>
supabase db push
supabase functions deploy agent-tick
supabase functions deploy send-tick
supabase functions deploy reply-tick
```

`supabase/config.toml` sets `verify_jwt = false` for both functions because `pg_cron` authenticates with the shared `INTERNAL_AGENT_TICK_SECRET` bearer token, which each function verifies. If your CLI version does not read that setting, add `--no-verify-jwt` to both deploy commands.

Set Edge Function secrets (these functions only proxy to the Next.js app):

```bash
supabase secrets set \
  APP_URL=https://your-app.vercel.app \
  INTERNAL_AGENT_TICK_SECRET=<same-long-random-string-as-Next.js>
```

The Next.js deployment (Vercel or similar) needs the required variables from `.env.local.example` (Anthropic, Supabase, search, `DEFAULT_FROM_EMAIL`, `NEXT_PUBLIC_APP_URL`, `INTERNAL_AGENT_TICK_SECRET`) plus the variables for the email provider you use. You can also save provider credentials in Settings after deploying.

Configure the settings used by `supabase/migrations/0013_cron_jobs.sql`:

```sql
alter database postgres set "app.settings.project_url" = 'https://<ref>.supabase.co';
alter database postgres set "app.settings.cron_secret" = '<INTERNAL_AGENT_TICK_SECRET>';
```

`agent-tick` runs every 5 minutes. `send-tick` and `reply-tick` run every 1 minute.

### Email providers

Pick **Resend**, **useSend**, or **SMTP** in **Settings → Autopilot & sending**. Every provider uses the same safety gate, daily limit, suppression list, footer, and unsubscribe headers.

**Resend**

1. Verify your sending domain in Resend and set SPF, DKIM, and DMARC.
2. Set `RESEND_API_KEY` on the Next.js server, and set the sender email in Settings (or `DEFAULT_FROM_EMAIL`) on that domain.
3. Add a webhook for delivery, open, click, bounce, complaint, and failure events pointing to `https://your-app.example/api/webhooks/resend`.
4. Put the webhook signing secret in `RESEND_WEBHOOK_SECRET`.
5. For reply detection, verify a receiving domain in Resend, add the MX record Resend shows, and add the `email.received` event to the same webhook. F09 Reach fetches the received message body with `RESEND_API_KEY` and matches it to the lead.

**useSend**

1. Create a useSend API key and verify your sending domain in useSend.
2. In Settings, choose **useSend**, enter the API key, and leave the URL blank for useSend Cloud. For a self-hosted server, enter its base URL (for example `https://send.example.com`). You can use `USESEND_API_KEY` and `USESEND_BASE_URL` instead.
3. Add a webhook in useSend pointing to `https://your-app.example/api/webhooks/usesend` for `email.delivered`, `email.opened`, `email.clicked`, `email.bounced`, `email.complained`, `email.failed`, `email.rejected`, `email.rendering_failure`, and `email.suppressed`. Copy the signing secret into Settings (or `USESEND_WEBHOOK_SECRET`).
4. **Do not use useSend or Amazon SES for cold outreach.** useSend sends through Amazon SES, and AWS rules ban unsolicited email. New SES accounts are also sandboxed (200 emails per 24 hours, verified recipients only) until AWS approves production access. Use useSend for opt-in or transactional mail.
5. Self-hosting useSend needs PostgreSQL, Redis, an AWS account with SES and SNS, and GitHub login. See the [useSend self-hosting guide](https://docs.usesend.com/self-hosting/overview).

**SMTP (your own mailbox)**

1. In Settings, choose **SMTP** and enter the host, port, encryption, username, password, and sender email. For Gmail or Microsoft 365, use an app password. You can use `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USERNAME`, and `SMTP_PASSWORD` instead.
2. Verify your sending domain and set SPF, DKIM, and DMARC. For Gmail or Microsoft 365, the provider sets these when you connect your domain; for another server, configure them yourself.
3. SMTP does not send delivery, open, bounce, or complaint events to F09 Reach. Watch the mailbox for bounces and remove bad addresses. Unsubscribe links and one-click headers still work.

**All providers:** warm up a new mailbox or domain before sending real volume. Start with a low daily email limit (10–20).

### Reply detection setup

Pick one or more sources:

- **Resend inbound:** follow the Resend inbound steps above. Add `email.received` to the webhook and add the MX record Resend gives you. No IMAP setup is needed. Set `RESEND_WEBHOOK_SECRET`; Resend webhook signatures are verified only when it is set (this also covers inbound replies).
- **IMAP polling (SMTP, useSend, or any mailbox):** in **Settings → Reply detection**, check the box and enter host, port, encryption, username, mailbox folder, and password. Gmail and Microsoft 365 need an app password (`imap.gmail.com:993` TLS for Gmail; `outlook.office365.com:993` TLS for Microsoft 365). Leave username or password blank to fall back to the SMTP login. `IMAP_*` variables are a server fallback. Deploy `reply-tick` and apply migration 0016 so the cron runs.
- **Signed reply webhook:** set `REPLY_WEBHOOK_SECRET`, then POST reply JSON to `https://your-app.example/api/webhooks/replies` with header `x-reply-webhook-secret: <secret>`, `Authorization: Bearer <secret>`, or `?secret=<secret>` (for parsers that only accept a URL). Common generic, Postmark inbound, and SendGrid Inbound Parse fields are accepted. Optional `business_id` and `lead_id` help matching. Example body:

  ```json
  {
    "from": "jane@acme.com",
    "to": "outreach@yourdomain.com",
    "subject": "Re: quick question",
    "text": "Interested — can you send pricing?",
    "message_id": "<abc@acme.com>"
  }
  ```

Replies are matched by `In-Reply-To` / `References` against the Message-ID F09 Reach sets on each send, then by sender email and receiving address. If no receiving business address matches, the sender must match exactly one contacted lead. IMAP checks start with a 7-day lookback, then read only newer UIDs. Replies that look automated (Out of Office) still stop follow-ups and sort into **Out of office**.

### First Autopilot run checklist

1. Complete onboarding and generate an active ICP.
2. Add your mailing address and a sender address on the verified domain in Settings.
3. Confirm every readiness item is green.
4. Approve a draft or two by hand first and read the copy.
5. Turn on Autopilot. The scheduler starts the first run within 5 minutes, then at most once a day.
6. Keep "Pause everything" within reach. Watch bounces and replies.

## Database schema

12 tables. All owner data is RLS-scoped to `businesses.owner_id = auth.uid()`; provider secrets are service-role only and `lead_replies` is owner-read-only.

- `businesses` — operator company profile plus Autopilot and sending settings (`autopilot_enabled`, `sending_paused`, `autopilot_daily_email_limit`, `autopilot_min_fit_score`, `autopilot_last_run_at`, `mailing_address`, `sender_name`, `sender_email`, `allowed_link_domains`, `email_provider`, `usesend_base_url`, `smtp_host`, `smtp_port`, `smtp_security`, `smtp_username`) and reply mailbox settings (`imap_enabled`, `imap_host`, `imap_port`, `imap_security`, `imap_username`, `imap_mailbox`, `imap_last_uid`, `imap_uidvalidity`, `imap_last_checked_at`, `imap_last_error`)
- `business_sending_credentials` — service-role-only secrets (`usesend_api_key`, `usesend_webhook_secret`, `smtp_password`, `imap_password`); no RLS policies for browser roles
- `icp_profiles` — versioned ICPs (one active at a time)
- `marketing_plans` — versioned 12-week plans
- `leads` — discovered companies and contacts (deduped on email/domain), plus `replied_at`, `last_reply_at`, `reply_category`, and `reply_needs_review`
- `email_sequences` — reserved for future multi-step sequences; F09 Reach currently sends first-touch email only
- `email_drafts` — `pending_approval | held | approved | sending | sent | rejected | failed | cancelled`, plus `auto_approved` and `hold_reason` (`stopped_on_reply` on a reply)
- `email_sends` — send records for Resend, useSend, or SMTP, plus `rfc_message_id`, `to_email`, and delivery/open/click/bounce/complaint events from webhooks
- `lead_replies` — inbound replies with sender, subject, body text/snippet, category (`interested | not_interested | out_of_office`), source (`rules | ai | fallback`), review flag, opt-out flag, and dedupe key; written only by the `record_lead_reply` RPC (service role)
- `agent_runs` + `agent_run_steps` — replayable agent state and cost tracking
- `unsubscribes` — permanent suppression list (opt-outs, bounces, complaints, reply opt-outs); written by the `record_unsubscribe` RPC

## Prompt caching and model routing

Long, stable system prompts (`agent-master`, `icp-architect`, `plan-strategist`, `email-copywriter`) plus the rendered business + ICP context block use Anthropic prompt caching. The business context includes the current outreach mode, fit threshold, and daily limit.

- **Primary model** (`ANTHROPIC_MODEL_PRIMARY`, default Claude Opus 4.7): ICP, plan, agent reasoning, copywriting.
- **Cheap model** (`ANTHROPIC_MODEL_CHEAP`, default Claude Haiku 4.5): lead-fit scoring.

## Repository layout

```
src/
  app/                       # Next.js App Router (auth + app + api)
    api/
      agent/start|tick       # manual start, cron runner + Autopilot scheduler
      autopilot              # settings, enable/disable, pause
      drafts/[id]/...        # edit, approve (gate checked), reject
      send/tick              # guarded send worker
      replies/tick           # IMAP reply poller (cron driver)
      unsubscribe            # one-click List-Unsubscribe
      webhooks/resend        # Resend delivery events, inbound email.received replies
      webhooks/usesend       # useSend delivery events + bounce/complaint suppression
      webhooks/replies       # signed generic inbound reply webhook
  components/                # UI + autopilot settings + draft review
  lib/
    agent/loop.ts            # tool-use orchestrator + daily budget check
    agent/scheduler.ts       # once-a-day Autopilot run scheduling
    agent/tools-registry.ts
    autopilot.ts             # readiness checks + sender resolution
    email/
      pre-send.ts            # deterministic safety gate (pure)
      message.ts             # HTML/text rendering, compliance footer, Message-ID
      providers.ts           # Resend, useSend, and SMTP adapters + readiness
      send.ts                # send worker
      replies.ts             # reply matching, dedupe, ingestion, payload normalization
      reply-classifier.ts    # rules + cheap Claude model + fallback sorting
      imap.ts                # IMAP mailbox polling and status
    prompts/system/          # cached system prompts
    tools/                   # per-tool implementations
    supabase/                # server, browser, admin clients
supabase/
  migrations/                # 0001 → 0016
  functions/agent-tick/      # cron driver → /api/agent/tick
  functions/send-tick/       # cron driver → /api/send/tick
  functions/reply-tick/      # cron driver → /api/replies/tick
```

## Current limits

- First-touch email only: no automated follow-up sequence generator yet. Reply detection still cancels any unsent drafts, including future follow-up steps, as soon as a reply arrives.
- Reply detection needs one source: Resend inbound (`email.received` plus MX record), an IMAP mailbox (Settings or `IMAP_*`), or the signed reply webhook. Without one, replies are not read. Classification uses keyword rules first, then Claude for ambiguous replies; if Claude is not configured or fails, an unclear reply goes to Interested with a review flag. The first IMAP check only looks back 7 days.
- SMTP and useSend do not send delivery, open, bounce, or complaint events to F09 Reach. Review bounces in the mailbox or add a reply/failure process. Unsubscribe links, one-click headers, reply opt-outs, and follow-up cancellation still work.
- No email enrichment or verification service: the agent only uses public email addresses it finds on company websites and skips drafting if none is found.
- Search requires Serper or Tavily. Sending supports Resend, useSend, or SMTP; the app does not include a hosted mailbox or SMTP server.
- useSend sends through Amazon SES. AWS rules ban unsolicited email, so use useSend only for opt-in or transactional email.
