import { after, NextResponse } from "next/server";
import { z } from "zod";
import { advanceRun } from "@/lib/agent/loop";
import { createClient } from "@/lib/supabase/server";
import { AUTOPILOT_GOAL, AUTOPILOT_MAX_STEPS } from "@/lib/agent/scheduler";

const Body = z.object({
  business_id: z.string().uuid(),
  goal: z.string().optional(),
  max_steps: z.number().int().min(1).max(100).optional(),
});

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });

  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("id", parsed.data.business_id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "not_found" }, { status: 404 });

  // Avoid stacking duplicate batches: clicking Run while a run is active
  // returns the active run instead of creating a second one.
  const { data: activeRun } = await supabase
    .from("agent_runs")
    .select("id")
    .eq("business_id", business.id)
    .in("status", ["scheduled", "running"])
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (activeRun) {
    return NextResponse.json({ run_id: activeRun.id, existing: true });
  }

  const { data: run, error } = await supabase
    .from("agent_runs")
    .insert({
      business_id: business.id,
      triggered_by: "user",
      triggered_user_id: user.id,
      goal: parsed.data.goal ?? AUTOPILOT_GOAL,
      input: { max_steps: parsed.data.max_steps ?? AUTOPILOT_MAX_STEPS },
      status: "scheduled",
      max_steps: parsed.data.max_steps ?? AUTOPILOT_MAX_STEPS,
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Work on the run once the response is sent. If the host cuts this off (serverless
  // time limits), the agent-tick cron job picks the run up where it stopped.
  after(async () => {
    while ((await advanceRun(run.id)) === "yielded");
  });

  return NextResponse.json({ run_id: run.id });
}

export const maxDuration = 60;
