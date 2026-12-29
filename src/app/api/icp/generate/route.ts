import { NextResponse } from "next/server";
import { z } from "zod";
import { getAnthropic, cachedSystem, MODELS, textOf } from "@/lib/anthropic";
import { createClient } from "@/lib/supabase/server";
import { ICP_ARCHITECT_SYSTEM } from "@/lib/prompts/system/icp-architect";
import { safeJsonParse } from "@/lib/prompts/render";
import type { Json } from "@/lib/supabase/types";

const Body = z.object({ business_id: z.string().uuid() });

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const json = await req.json();
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });

  const { data: business, error: bErr } = await supabase
    .from("businesses")
    .select("*")
    .eq("id", parsed.data.business_id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (bErr || !business) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const userPrompt = [
    `Business name: ${business.name}`,
    business.website_url ? `Website: ${business.website_url}` : null,
    business.industry ? `Industry: ${business.industry}` : null,
    business.description ? `Description: ${business.description}` : null,
    business.primary_offer ? `Primary offer: ${business.primary_offer}` : null,
    business.pricing_model ? `Pricing model: ${business.pricing_model}` : null,
    business.target_region ? `Target region: ${business.target_region}` : null,
    business.value_propositions?.length
      ? `Value propositions: ${(business.value_propositions as string[]).join("; ")}`
      : null,
    "",
    "Produce the ICP JSON now.",
  ]
    .filter(Boolean)
    .join("\n");

  let response;
  try {
    response = await getAnthropic().messages.create({
      model: MODELS.primary,
      max_tokens: 8000,
      system: [cachedSystem(ICP_ARCHITECT_SYSTEM)],
      messages: [{ role: "user", content: userPrompt }],
    });
  } catch (err) {
    // Bad key, no credit, overloaded: show the reason instead of a blank 500.
    const error = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error }, { status: 502 });
  }

  const text = textOf(response);

  const icp = safeJsonParse<{
    persona_name: string;
    firmographics: Json;
    psychographics: Json;
    disqualifiers: Json;
    search_keywords: string[];
    target_titles: string[];
  }>(text);

  if (!icp) {
    return NextResponse.json({ error: "model_returned_invalid_json", raw: text }, { status: 502 });
  }

  // Deactivate prior active ICPs.
  await supabase
    .from("icp_profiles")
    .update({ is_active: false })
    .eq("business_id", business.id)
    .eq("is_active", true);

  // Determine new version.
  const { data: latest } = await supabase
    .from("icp_profiles")
    .select("version")
    .eq("business_id", business.id)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextVersion = ((latest?.version as number | undefined) ?? 0) + 1;

  const { data: inserted, error: iErr } = await supabase
    .from("icp_profiles")
    .insert({
      business_id: business.id,
      version: nextVersion,
      is_active: true,
      persona_name: icp.persona_name,
      firmographics: icp.firmographics,
      psychographics: icp.psychographics,
      disqualifiers: icp.disqualifiers,
      search_keywords: icp.search_keywords ?? [],
      target_titles: icp.target_titles ?? [],
      generated_by: MODELS.primary,
      raw_prompt: userPrompt,
    })
    .select("*")
    .single();
  if (iErr) return NextResponse.json({ error: iErr.message }, { status: 500 });

  return NextResponse.json({ icp: inserted, usage: response.usage });
}

export const maxDuration = 300;
