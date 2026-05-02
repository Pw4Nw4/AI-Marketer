// deno-lint-ignore-file no-explicit-any
// Supabase Edge Function: agent-tick
//
// Scheduled by pg_cron every 5 minutes. Picks up one scheduled/running agent_runs
// row and POSTs to the Next.js /api/agent/tick endpoint to advance it.
//
// We keep the Anthropic SDK + tool dispatch on the Next.js side so we have a
// single implementation. The Edge Function is just a cron driver.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_URL = Deno.env.get("APP_URL")!;
const INTERNAL_AGENT_TICK_SECRET = Deno.env.get("INTERNAL_AGENT_TICK_SECRET")!;

Deno.serve(async () => {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Find one pending run
  const { data: run } = await supabase
    .from("agent_runs")
    .select("id")
    .in("status", ["scheduled", "running"])
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!run) {
    return new Response(JSON.stringify({ ok: true, skipped: "no_pending_runs" }), {
      headers: { "content-type": "application/json" },
    });
  }

  const res = await fetch(`${APP_URL}/api/agent/tick`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${INTERNAL_AGENT_TICK_SECRET}`,
    },
    body: JSON.stringify({ run_id: run.id }),
  });
  const text = await res.text();
  return new Response(JSON.stringify({ ok: res.ok, status: res.status, body: text }), {
    headers: { "content-type": "application/json" },
  });
});
