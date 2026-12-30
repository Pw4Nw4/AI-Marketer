import { NextResponse } from "next/server";
import { z } from "zod";
import { getAnthropic, cachedSystem, MODELS, textOf } from "@/lib/anthropic";
import { createClient } from "@/lib/supabase/server";
import { PLAN_STRATEGIST_SYSTEM } from "@/lib/prompts/system/plan-strategist";
import { renderBusinessContext, safeJsonParse } from "@/lib/prompts/render";
import type { Json } from "@/lib/supabase/types";

const Body = z.object({ business_id: z.string().uuid() });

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
    .select("*")
    .eq("id", parsed.data.business_id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { data: icp } = await supabase
    .from("icp_profiles")
    .select("*")
    .eq("business_id", business.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!icp) return NextResponse.json({ error: "no_active_icp" }, { status: 400 });

  const ctx = renderBusinessContext(business, icp);

  let response;
  try {
    response = await getAnthropic().messages.create({
      model: MODELS.primary,
      max_tokens: 16000,
      system: [cachedSystem(PLAN_STRATEGIST_SYSTEM), cachedSystem(ctx)],
      messages: [
        {
          role: "user",
          content:
            "Produce the 12-week marketing plan JSON now. Bias toward outbound that compounds and founder-led content.",
        },
      ],
    });
  } catch (err) {
    // Bad key, no credit, overloaded: show the reason instead of a blank 500.
    const error = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error }, { status: 502 });
  }

  const text = textOf(response);

  const plan = safeJsonParse<{
    title: string;
    objectives: Json;
    channels: Json;
    content_pillars: string[];
    weekly_calendar: Json;
    budget_estimate_monthly_usd: number;
    markdown: string;
  }>(text);

  if (!plan) {
    return NextResponse.json({ error: "model_returned_invalid_json", raw: text }, { status: 502 });
  }

  const { data: latest } = await supabase
    .from("marketing_plans")
    .select("version")
    .eq("business_id", business.id)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextVersion = ((latest?.version as number | undefined) ?? 0) + 1;

  const { data: inserted, error } = await supabase
    .from("marketing_plans")
    .insert({
      business_id: business.id,
      icp_profile_id: icp.id,
      version: nextVersion,
      title: plan.title,
      objectives: plan.objectives,
      channels: plan.channels,
      content_pillars: plan.content_pillars ?? [],
      weekly_calendar: plan.weekly_calendar,
      budget_estimate: plan.budget_estimate_monthly_usd,
      markdown: plan.markdown,
      status: "draft",
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ plan: inserted, usage: response.usage });
}

export const maxDuration = 300;
