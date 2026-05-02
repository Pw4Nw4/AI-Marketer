import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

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

  const { data: run, error } = await supabase
    .from("agent_runs")
    .insert({
      business_id: business.id,
      triggered_by: "user",
      triggered_user_id: user.id,
      goal:
        parsed.data.goal ??
        "Find 5-10 high-fit leads matching the active ICP and draft a personalized first-touch email for each. Stop when the batch is complete.",
      input: { max_steps: parsed.data.max_steps ?? 30 },
      status: "scheduled",
      max_steps: parsed.data.max_steps ?? 30,
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ run_id: run.id });
}
