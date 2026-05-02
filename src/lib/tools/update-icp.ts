import type { ToolDef } from "@/lib/agent/types";

export const updateIcpTool: ToolDef = {
  name: "update_icp",
  description:
    "Refine the active ICP based on what you learned during prospecting. Adds a new ICP version and deactivates the old one. Use sparingly — only after you have evidence the current ICP is wrong.",
  input_schema: {
    type: "object",
    properties: {
      persona_name: { type: "string" },
      firmographics: { type: "object" },
      psychographics: { type: "object" },
      disqualifiers: { type: "object" },
      search_keywords: { type: "array", items: { type: "string" } },
      target_titles: { type: "array", items: { type: "string" } },
      reasoning: { type: "string", description: "Why this revision is justified." },
    },
    required: ["reasoning"],
  },
  async handler(input, ctx) {
    const { supabase, businessId } = ctx;
    const { data: current } = await supabase
      .from("icp_profiles")
      .select("*")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .maybeSingle();
    if (!current) return { ok: false, error: "no active icp" };

    await supabase
      .from("icp_profiles")
      .update({ is_active: false })
      .eq("id", current.id);

    const next = {
      business_id: businessId,
      version: ((current.version as number) ?? 0) + 1,
      is_active: true,
      persona_name: (input.persona_name as string | undefined) ?? current.persona_name,
      firmographics:
        (input.firmographics as Record<string, unknown> | undefined) ?? current.firmographics,
      psychographics:
        (input.psychographics as Record<string, unknown> | undefined) ?? current.psychographics,
      disqualifiers:
        (input.disqualifiers as Record<string, unknown> | undefined) ?? current.disqualifiers,
      search_keywords: (input.search_keywords as string[] | undefined) ?? current.search_keywords,
      target_titles: (input.target_titles as string[] | undefined) ?? current.target_titles,
      generated_by: "agent_revision",
      raw_prompt: String(input.reasoning ?? ""),
    };
    const { data: inserted, error } = await supabase
      .from("icp_profiles")
      .insert(next)
      .select("id, version")
      .single();
    if (error) return { ok: false, error: error.message };
    return { ok: true, result: inserted };
  },
};
