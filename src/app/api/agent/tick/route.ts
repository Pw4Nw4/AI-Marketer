import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { advanceRun } from "@/lib/agent/loop";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Internal endpoint called by the `agent-tick` Edge Function (or for manual testing).
 * Authorized via the INTERNAL_AGENT_TICK_SECRET header.
 *
 * If a run_id is provided, advance that run.
 * Otherwise, find one scheduled/running run and advance it.
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${env.INTERNAL_AGENT_TICK_SECRET}`;
  if (auth !== expected) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  let runId: string | undefined = typeof body?.run_id === "string" ? body.run_id : undefined;

  if (!runId) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("agent_runs")
      .select("id")
      .in("status", ["scheduled", "running"])
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    runId = data?.id as string | undefined;
    if (!runId) return NextResponse.json({ ok: true, skipped: "no_pending_runs" });
  }

  const outcome = await advanceRun(runId);
  return NextResponse.json({ ok: true, run_id: runId, outcome });
}

export const maxDuration = 60;
