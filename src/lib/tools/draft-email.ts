import type { ToolDef } from "@/lib/agent/types";
import { anthropic, cachedSystem, MODELS } from "@/lib/anthropic";
import { EMAIL_COPYWRITER_SYSTEM } from "@/lib/prompts/system/email-copywriter";
import { renderBusinessContext, safeJsonParse } from "@/lib/prompts/render";

export const draftEmailTool: ToolDef = {
  name: "draft_email",
  description:
    "Generate a personalized cold email for a saved lead and persist it as a draft with status='pending_approval'. Provide a concrete personalization hook in the directive (e.g. 'reference their Series B announcement'). The actual subject + body are written by a copywriter sub-call.",
  input_schema: {
    type: "object",
    properties: {
      lead_id: { type: "string" },
      step_number: { type: "integer", default: 1 },
      directive: {
        type: "string",
        description:
          "Brief instruction for the copywriter: what to lead with, what specific evidence to reference, what CTA to use.",
      },
    },
    required: ["lead_id", "directive"],
  },
  async handler(input, ctx) {
    const { supabase, businessId, runId } = ctx;
    const leadId = String(input.lead_id);
    const directive = String(input.directive);
    const stepNumber = Number(input.step_number ?? 1);

    const { data: lead } = await supabase
      .from("leads")
      .select("*")
      .eq("id", leadId)
      .eq("business_id", businessId)
      .maybeSingle();
    if (!lead) return { ok: false, error: "lead not found" };

    const { data: business } = await supabase
      .from("businesses")
      .select("*")
      .eq("id", businessId)
      .single();
    const { data: icp } = await supabase
      .from("icp_profiles")
      .select("*")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .maybeSingle();

    const ctxBlock = renderBusinessContext(business as any, icp as any);

    const userPrompt = JSON.stringify({
      lead: {
        company_name: lead.company_name,
        company_domain: lead.company_domain,
        contact_name: lead.contact_name,
        contact_title: lead.contact_title,
        source_url: lead.source_url,
        evidence: lead.evidence,
        fit_reasoning: lead.fit_reasoning,
      },
      directive,
      step_number: stepNumber,
    });

    const res = await anthropic.messages.create({
      model: MODELS.primary,
      max_tokens: 512,
      temperature: 0.7,
      system: [cachedSystem(EMAIL_COPYWRITER_SYSTEM), cachedSystem(ctxBlock)],
      messages: [{ role: "user", content: userPrompt }],
    });

    const text = res.content
      .filter((b): b is { type: "text"; text: string } => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    const draft = safeJsonParse<{ subject: string; body_markdown: string }>(text);
    if (!draft) return { ok: false, error: "copy_parse_failed" };

    const html = markdownToHtml(draft.body_markdown);

    const { data: inserted, error } = await supabase
      .from("email_drafts")
      .insert({
        business_id: businessId,
        lead_id: leadId,
        step_number: stepNumber,
        subject: draft.subject.trim(),
        body_markdown: draft.body_markdown.trim(),
        body_html: html,
        status: "pending_approval",
        approval_required: true,
        generated_in_run: runId,
      })
      .select("id, subject")
      .single();
    if (error) return { ok: false, error: error.message };

    return {
      ok: true,
      result: {
        draft_id: inserted.id,
        subject: inserted.subject,
        body_preview: draft.body_markdown.slice(0, 200),
      },
    };
  },
};

function markdownToHtml(md: string): string {
  // Minimal: paragraphs only. ReactMarkdown is used in the UI for rich rendering.
  const escaped = md
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const paras = escaped.split(/\n\s*\n/).map((p) => `<p>${p.replace(/\n/g, "<br/>")}</p>`);
  return paras.join("\n");
}
