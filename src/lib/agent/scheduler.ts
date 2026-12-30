import { sendingEnabled } from "@/lib/env";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

export const AUTOPILOT_GOAL =
  "Find 5-10 high-fit companies for the active ICP, verify each on its website, save the leads, score fit, and draft one personalized first-touch email per qualified lead. Use draft_email for each qualified lead. Stop when the batch is complete.";

// pg_cron ticks every 5 minutes, so allow a small margin under 24 hours. Each
// business still gets at most one automatically scheduled run per day.
export const AUTOPILOT_RUN_INTERVAL_MS = 23 * 60 * 60 * 1000;
export const AUTOPILOT_MAX_STEPS = 40;

/**
 * Schedule one prospecting run for the next business whose Autopilot is on,
 * not paused, has an active ICP, and has not had an automatic run in the last
 * day. A compare-and-swap on autopilot_last_run_at prevents duplicate runs
 * when cron ticks overlap.
 */
export async function scheduleDueAutopilotRun(supabase: AdminClient): Promise<string | null> {
  if (!sendingEnabled()) return null; // Autopilot can't run while email sending is off.
  const cutoff = new Date(Date.now() - AUTOPILOT_RUN_INTERVAL_MS).toISOString();

  const { data: candidateRows, error: candidateError } = await supabase
    .from("businesses")
    .select("id, autopilot_last_run_at")
    .eq("autopilot_enabled", true)
    .eq("sending_paused", false)
    .or(`autopilot_last_run_at.is.null,autopilot_last_run_at.lte.${cutoff}`)
    .order("autopilot_last_run_at", { ascending: true, nullsFirst: true })
    .limit(10);
  if (candidateError || !candidateRows || candidateRows.length === 0) return null;

  for (const candidate of candidateRows as Array<{ id: string; autopilot_last_run_at: string | null }>) {
    const { data: activeIcp } = await supabase
      .from("icp_profiles")
      .select("id")
      .eq("business_id", candidate.id)
      .eq("is_active", true)
      .maybeSingle();
    if (!activeIcp) continue;

    const { data: activeRun } = await supabase
      .from("agent_runs")
      .select("id")
      .eq("business_id", candidate.id)
      .in("status", ["scheduled", "running"])
      .limit(1)
      .maybeSingle();
    if (activeRun) continue;

    const claimedAt = new Date().toISOString();
    let claimQuery = supabase
      .from("businesses")
      .update({ autopilot_last_run_at: claimedAt })
      .eq("id", candidate.id)
      .eq("autopilot_enabled", true)
      .eq("sending_paused", false);
    claimQuery = candidate.autopilot_last_run_at
      ? claimQuery.lte("autopilot_last_run_at", cutoff)
      : claimQuery.is("autopilot_last_run_at", null);
    const { data: claimed } = await claimQuery.select("id").maybeSingle();
    if (!claimed) continue;

    const { data: run, error: runError } = await supabase
      .from("agent_runs")
      .insert({
        business_id: candidate.id,
        triggered_by: "cron",
        goal: AUTOPILOT_GOAL,
        input: { source: "autopilot" },
        status: "scheduled",
        max_steps: AUTOPILOT_MAX_STEPS,
      })
      .select("id")
      .single();

    if (runError || !run) {
      await supabase
        .from("businesses")
        .update({ autopilot_last_run_at: candidate.autopilot_last_run_at })
        .eq("id", candidate.id)
        .eq("autopilot_last_run_at", claimedAt);
      continue;
    }
    return String((run as { id: string }).id);
  }

  return null;
}
