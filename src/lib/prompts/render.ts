type BusinessLike = {
  name: string;
  website_url?: string | null;
  industry?: string | null;
  description?: string | null;
  value_propositions?: string[] | null;
  brand_voice?: Record<string, unknown> | null;
  primary_offer?: string | null;
  pricing_model?: string | null;
  target_region?: string | null;
  autopilot_enabled?: boolean | null;
  sending_paused?: boolean | null;
  autopilot_daily_email_limit?: number | null;
  autopilot_min_fit_score?: number | null;
};

type IcpLike = {
  persona_name?: string | null;
  firmographics?: Record<string, unknown> | null;
  psychographics?: Record<string, unknown> | null;
  disqualifiers?: Record<string, unknown> | null;
  search_keywords?: string[] | null;
  target_titles?: string[] | null;
};

/**
 * Render business + ICP context as one stable, cacheable string.
 * Used as a cached system block on every agent step.
 */
export function renderBusinessContext(business: BusinessLike, icp?: IcpLike | null): string {
  const lines: string[] = [];
  lines.push("# Business");
  lines.push(`- Name: ${business.name}`);
  if (business.website_url) lines.push(`- Website: ${business.website_url}`);
  if (business.industry) lines.push(`- Industry: ${business.industry}`);
  if (business.description) lines.push(`- Description: ${business.description}`);
  if (business.primary_offer) lines.push(`- Primary offer: ${business.primary_offer}`);
  if (business.pricing_model) lines.push(`- Pricing model: ${business.pricing_model}`);
  if (business.target_region) lines.push(`- Target region: ${business.target_region}`);
  if (business.value_propositions?.length) {
    lines.push(`- Value propositions:`);
    for (const v of business.value_propositions) lines.push(`  - ${v}`);
  }
  if (business.brand_voice && Object.keys(business.brand_voice).length) {
    lines.push(`- Brand voice: ${JSON.stringify(business.brand_voice)}`);
  }

  if (business.autopilot_enabled && !business.sending_paused) {
    lines.push(
      "- Outreach mode: Autopilot ON. Compliant drafts are auto-approved, queued, and sent automatically within the daily limit. Drafts that fail a safety check are held for human review.",
    );
  } else if (business.autopilot_enabled && business.sending_paused) {
    lines.push(
      "- Outreach mode: Autopilot is ON but the operator paused sending. Drafts wait as pending approval; do not call queue_email.",
    );
  } else {
    lines.push(
      "- Outreach mode: Manual approval. Every draft waits for the operator before sending.",
    );
  }
  lines.push(`- Minimum fit score for drafting: ${business.autopilot_min_fit_score ?? 70}`);
  lines.push(
    `- Daily email limit: ${business.autopilot_daily_email_limit ?? 20} emails per 24 hours`,
  );

  if (icp) {
    lines.push("");
    lines.push("# Active ICP");
    if (icp.persona_name) lines.push(`- Persona: ${icp.persona_name}`);
    if (icp.firmographics) lines.push(`- Firmographics: ${JSON.stringify(icp.firmographics)}`);
    if (icp.psychographics) lines.push(`- Psychographics: ${JSON.stringify(icp.psychographics)}`);
    if (icp.disqualifiers) lines.push(`- Disqualifiers: ${JSON.stringify(icp.disqualifiers)}`);
    if (icp.search_keywords?.length) lines.push(`- Search keywords: ${icp.search_keywords.join(", ")}`);
    if (icp.target_titles?.length) lines.push(`- Target titles: ${icp.target_titles.join(", ")}`);
  }
  return lines.join("\n");
}

export function safeJsonParse<T>(s: string): T | null {
  try {
    // Strip markdown fences if Claude added them despite instructions.
    const cleaned = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}
