import type { ToolDef } from "@/lib/agent/types";
import { getAnthropic, cachedSystem, MODELS } from "@/lib/anthropic";
import { EMAIL_COPYWRITER_SYSTEM } from "@/lib/prompts/system/email-copywriter";
import { renderBusinessContext, safeJsonParse } from "@/lib/prompts/render";
import {
  DEFAULT_AUTOPILOT_MIN_FIT_SCORE,
  effectiveSender,
  normalizeDomainSettings,
} from "@/lib/autopilot";
import { runPreSendGate } from "@/lib/email/pre-send";
import { markdownToHtml } from "@/lib/email/message";
import { loadSendingCredentials, providerStatus } from "@/lib/email/providers";

export const draftEmailTool: ToolDef = {
  name: "draft_email",
  description:
    "Generate a personalized cold email for a saved lead and persist it. With Autopilot on, a draft that passes all safety checks is automatically approved and queued for the send worker; drafts that fail a check are held for human review. With Autopilot off (or paused), the draft is saved as pending_approval. Provide a concrete personalization hook in the directive (for example, 'reference their new Phoenix location'). The subject and body are written by a copywriter sub-call.",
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
    const directive = String(input.directive ?? "").trim();
    const stepNumber = Math.max(1, Math.round(Number(input.step_number ?? 1)) || 1);
    if (!directive) return { ok: false, error: "directive is required" };

    const { data: lead } = await supabase
      .from("leads")
      .select("*")
      .eq("id", leadId)
      .eq("business_id", businessId)
      .maybeSingle();
    if (!lead) return { ok: false, error: "lead not found" };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const leadRow = lead as any;
    if (leadRow.status === "replied" || leadRow.status === "contacted" || leadRow.status === "disqualified") {
      return { ok: false, error: `lead_not_draftable:${leadRow.status}` };
    }
    if (!leadRow.contact_email) {
      return { ok: false, error: "lead_has_no_public_email" };
    }

    // First-touch only: never create a second draft for the same lead.
    const { data: existingDraft } = await supabase
      .from("email_drafts")
      .select("id, status")
      .eq("business_id", businessId)
      .eq("lead_id", leadId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existingDraft) {
      return {
        ok: false,
        error: `already_drafted:${(existingDraft as { id: string; status: string }).status}:${(existingDraft as { id: string }).id}`,
      };
    }

    const [{ data: business }, { data: icp }] = await Promise.all([
      supabase.from("businesses").select("*").eq("id", businessId).single(),
      supabase
        .from("icp_profiles")
        .select("*")
        .eq("business_id", businessId)
        .eq("is_active", true)
        .maybeSingle(),
    ]);
    if (!business) return { ok: false, error: "business not found" };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const businessRow = business as any;
    const ctxBlock = renderBusinessContext(businessRow, icp as any);

    const userPrompt = JSON.stringify({
      lead: {
        company_name: leadRow.company_name,
        company_domain: leadRow.company_domain,
        contact_name: leadRow.contact_name,
        contact_title: leadRow.contact_title,
        source_url: leadRow.source_url,
        evidence: leadRow.evidence,
        fit_reasoning: leadRow.fit_reasoning,
      },
      directive,
      step_number: stepNumber,
    });

    const res = await getAnthropic().messages.create({
      model: MODELS.primary,
      max_tokens: 512,
      temperature: 0.7,
      system: [cachedSystem(EMAIL_COPYWRITER_SYSTEM), cachedSystem(ctxBlock)],
      messages: [{ role: "user", content: userPrompt }],
    });

    const text = res.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .filter(Boolean)
      .join("\n");
    const draft = safeJsonParse<{ subject: string; body_markdown: string }>(text);
    if (!draft || typeof draft.subject !== "string" || typeof draft.body_markdown !== "string") {
      return { ok: false, error: "copy_parse_failed" };
    }

    const subject = draft.subject.trim();
    const bodyMarkdown = draft.body_markdown.trim();
    if (!subject || !bodyMarkdown) return { ok: false, error: "copy_empty" };

    const sender = effectiveSender(businessRow);
    const gate = runPreSendGate({
      subject,
      bodyMarkdown,
      recipientEmail: leadRow.contact_email ?? null,
      recipientCompanyDomain: leadRow.company_domain ?? null,
      senderEmail: sender.email,
      senderName: sender.name,
      websiteUrl: businessRow.website_url ?? null,
      allowedLinkDomains: normalizeDomainSettings(businessRow.allowed_link_domains),
      mailingAddress: businessRow.mailing_address ?? null,
    });

    const autopilotOn = !!businessRow.autopilot_enabled && !businessRow.sending_paused;

    let status: "approved" | "held" | "pending_approval" = "pending_approval";
    let holdReason: string | null = null;

    if (autopilotOn) {
      const reasons = new Set(gate.reasons);

      const sendingStatus = providerStatus(businessRow, await loadSendingCredentials(businessId));
      if (!sendingStatus.ok) {
        reasons.add(sendingStatus.reason ?? "email_sending_not_configured");
      }

      const minFit = Number(
        businessRow.autopilot_min_fit_score ?? DEFAULT_AUTOPILOT_MIN_FIT_SCORE,
      );
      const fit = Number(leadRow.fit_score);
      if (!Number.isFinite(fit)) {
        reasons.add("lead_not_scored");
      } else if (fit < minFit) {
        reasons.add(`fit_score_below_threshold:${fit}<${minFit}`);
      }

      if (leadRow.contact_email) {
        const { data: suppressed } = await supabase
          .from("unsubscribes")
          .select("id")
          .eq("business_id", businessId)
          .eq("email", String(leadRow.contact_email).toLowerCase())
          .maybeSingle();
        if (suppressed) reasons.add("recipient_suppressed");
      }

      if (reasons.size === 0) {
        status = "approved";
      } else {
        status = "held";
        holdReason = Array.from(reasons).join("; ");
      }
    }

    const autoApproved = status === "approved";
    const nowIso = new Date().toISOString();

    const { data: inserted, error } = await supabase
      .from("email_drafts")
      .insert({
        business_id: businessId,
        lead_id: leadId,
        step_number: stepNumber,
        subject,
        body_markdown: bodyMarkdown,
        body_html: markdownToHtml(bodyMarkdown),
        from_name: sender.name,
        from_email: sender.email,
        status,
        approval_required: !autoApproved,
        auto_approved: autoApproved,
        approved_at: autoApproved ? nowIso : null,
        scheduled_at: autoApproved ? nowIso : null,
        hold_reason: holdReason,
        generated_in_run: runId,
      })
      .select("id, subject, status")
      .single();
    if (error) return { ok: false, error: error.message };

    const result = inserted as { id: string; subject: string; status: string };
    const message = autoApproved
      ? "Autopilot approved and queued this draft for the send worker."
      : status === "held"
        ? "Autopilot held this draft for human review because it did not pass every check."
        : businessRow.autopilot_enabled && businessRow.sending_paused
          ? "Sending is paused. The draft was saved as pending approval."
          : "Manual approval mode. The draft was saved as pending approval.";

    return {
      ok: true,
      result: {
        draft_id: result.id,
        subject: result.subject,
        body_preview: bodyMarkdown.slice(0, 200),
        status: result.status,
        auto_approved: autoApproved,
        hold_reason: holdReason,
        message,
      },
    };
  },
};
