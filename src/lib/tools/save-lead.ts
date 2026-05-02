import type { ToolDef } from "@/lib/agent/types";

export const saveLeadTool: ToolDef = {
  name: "save_lead",
  description:
    "Persist a discovered prospect. Deduplicates on (business_id, contact_email) and (business_id, company_domain). Use after you have read at least one source page and have evidence the company matches the ICP.",
  input_schema: {
    type: "object",
    properties: {
      company_name: { type: "string" },
      company_domain: { type: "string", description: "e.g. acme.com (no protocol)" },
      contact_name: { type: "string" },
      contact_title: { type: "string" },
      contact_email: { type: "string", description: "Public email if found, else omit." },
      contact_linkedin: { type: "string" },
      source_url: { type: "string", description: "Where you found them." },
      evidence: {
        type: "object",
        description:
          "Free-form summary: { snippets: string[], why_fits: string, signals: string[] }",
      },
    },
    required: ["company_name", "source_url", "evidence"],
  },
  async handler(input, ctx) {
    const { supabase, businessId, runId } = ctx;
    const { data: icp } = await supabase
      .from("icp_profiles")
      .select("id")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .maybeSingle();

    const row = {
      business_id: businessId,
      icp_profile_id: (icp?.id as string | undefined) ?? null,
      company_name: String(input.company_name),
      company_domain: input.company_domain ? normalizeDomain(String(input.company_domain)) : null,
      contact_name: input.contact_name ? String(input.contact_name) : null,
      contact_title: input.contact_title ? String(input.contact_title) : null,
      contact_email: input.contact_email ? String(input.contact_email).toLowerCase() : null,
      contact_linkedin: input.contact_linkedin ? String(input.contact_linkedin) : null,
      source: "agent",
      source_url: String(input.source_url),
      evidence: input.evidence ?? {},
      status: "new" as const,
      discovered_in_run: runId,
    };

    // Upsert by email if present; otherwise by domain.
    if (row.contact_email) {
      const { data: existing } = await supabase
        .from("leads")
        .select("id")
        .eq("business_id", businessId)
        .eq("contact_email", row.contact_email)
        .maybeSingle();
      if (existing) return { ok: true, result: { lead_id: existing.id, deduped: true } };
    } else if (row.company_domain) {
      const { data: existing } = await supabase
        .from("leads")
        .select("id")
        .eq("business_id", businessId)
        .eq("company_domain", row.company_domain)
        .maybeSingle();
      if (existing) return { ok: true, result: { lead_id: existing.id, deduped: true } };
    }

    const { data: inserted, error } = await supabase
      .from("leads")
      .insert(row)
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    return { ok: true, result: { lead_id: inserted.id, deduped: false } };
  },
};

function normalizeDomain(raw: string): string {
  return raw
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .toLowerCase();
}
