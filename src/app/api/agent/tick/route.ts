import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { advanceRun } from "@/lib/agent/loop";
import { scheduleDueAutopilotRun } from "@/lib/agent/scheduler";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Internal endpoint called by the `agent-tick` Edge Function (or for manual testing).
 * Authorized via the INTERNAL_AGENT_TICK_SECRET header.
 *
 * If a run_id is provided, advance that run. Otherwise, pick the oldest
 * scheduled/running run. If none exists, schedule an Autopilot run for a
 * business that is due, then advance it.
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${env.INTERNAL_AGENT_TICK_SECRET}`;
  if (auth !== expected) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  let runId: string | undefined = typeof body?.run_id === "string" ? body.run_id : undefined;
  let scheduledByAutopilot = false;

  const admin = createAdminClient();
  if (!runId) {
    const { data } = await admin
      .from("agent_runs")
      .select("id")
      .in("status", ["scheduled", "running"])
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    runId = data?.id as string | undefined;

    if (!runId) {
      const autopilotRunId = await scheduleDueAutopilotRun(admin);
      if (autopilotRunId) {
        runId = autopilotRunId;
        scheduledByAutopilot = true;
      }
    }
    if (!runId) return NextResponse.json({ ok: true, skipped: "no_pending_runs" });
  }

  const outcome = await advanceRun(runId);
  return NextResponse.json({ ok: true, run_id: runId, outcome, scheduled_by_autopilot: scheduledByAutopilot });
}

export const maxDuration = 60;
