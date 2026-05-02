import type { ToolDef } from "@/lib/agent/types";
import { anthropic, MODELS } from "@/lib/anthropic";
import { safeJsonParse } from "@/lib/prompts/render";

const SYSTEM = `You are a lead-fit scorer. You will be given:
- An Ideal Customer Profile (ICP)
- A lead's evidence (company_name, source URL, snippets, signals)

Return ONLY a JSON object: { "score": number 0-100, "reasoning": string (1-2 sentences) }.
- 80-100: textbook-fit, clear signals match firmographics + at least one psychographic trigger.
- 60-79: plausible fit, missing 1-2 signals.
- 40-59: weak fit, mostly inferred.
- 0-39: poor fit or matches a disqualifier.`;

export const scoreLeadFitTool: ToolDef = {
  name: "score_lead_fit",
  description:
    "Score a saved lead against the active ICP using a cheap classification model. Returns 0-100 and a short reasoning. Updates the lead row with fit_score and fit_reasoning.",
  input_schema: {
    type: "object",
    properties: { lead_id: { type: "string" } },
    required: ["lead_id"],
  },
  async handler(input, ctx) {
    const leadId = String(input.lead_id);
    const { supabase, businessId } = ctx;

    const { data: lead } = await supabase
      .from("leads")
      .select("*")
      .eq("id", leadId)
      .eq("business_id", businessId)
      .maybeSingle();
    if (!lead) return { ok: false, error: "lead not found" };

    const { data: icp } = await supabase
      .from("icp_profiles")
      .select("*")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .maybeSingle();
    if (!icp) return { ok: false, error: "no active icp" };

    const userPrompt = JSON.stringify({
      icp: {
        persona_name: icp.persona_name,
        firmographics: icp.firmographics,
        psychographics: icp.psychographics,
        disqualifiers: icp.disqualifiers,
      },
      lead: {
        company_name: lead.company_name,
        company_domain: lead.company_domain,
        contact_title: lead.contact_title,
        source_url: lead.source_url,
        evidence: lead.evidence,
      },
    });

    const res = await anthropic.messages.create({
      model: MODELS.cheap,
      max_tokens: 256,
      temperature: 0,
      system: SYSTEM,
      messages: [{ role: "user", content: userPrompt }],
    });

    const text = res.content
      .filter((b): b is { type: "text"; text: string } => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    const parsed = safeJsonParse<{ score: number; reasoning: string }>(text);
    if (!parsed) return { ok: false, error: `score_parse_failed: ${text.slice(0, 200)}` };

    const score = Math.max(0, Math.min(100, Math.round(parsed.score)));
    const status = score >= 60 ? "qualified" : score < 40 ? "disqualified" : "new";

    await supabase
      .from("leads")
      .update({
        fit_score: score,
        fit_reasoning: parsed.reasoning,
        status,
      })
      .eq("id", leadId);

    return { ok: true, result: { lead_id: leadId, score, reasoning: parsed.reasoning, status } };
  },
};
