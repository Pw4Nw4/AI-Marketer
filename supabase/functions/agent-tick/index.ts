// Supabase Edge Function: agent-tick
//
// Scheduled by pg_cron every 5 minutes. Calls the Next.js /api/agent/tick
// endpoint. The Next.js side picks the next pending run, schedules a due
// Autopilot run when none is active, and advances the run by one budgeted
// batch of steps.

const APP_URL = (Deno.env.get("APP_URL") ?? "").replace(/\/+$/, "");
const INTERNAL_AGENT_TICK_SECRET = Deno.env.get("INTERNAL_AGENT_TICK_SECRET") ?? "";

Deno.serve(async (req) => {
  if (
    !INTERNAL_AGENT_TICK_SECRET ||
    (req.headers.get("authorization") ?? "") !== `Bearer ${INTERNAL_AGENT_TICK_SECRET}`
  ) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  if (!APP_URL) return json({ ok: false, error: "APP_URL_not_set" }, 500);

  try {
    const res = await fetch(`${APP_URL}/api/agent/tick`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${INTERNAL_AGENT_TICK_SECRET}`,
      },
      body: "{}",
    });
    const text = await res.text();
    return json({ ok: res.ok, status: res.status, body: text }, res.ok ? 200 : 502);
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : String(err) }, 502);
  }
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}
