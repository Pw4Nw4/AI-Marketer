import { randomUUID } from "node:crypto";
import { env, sendingEnabled } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { effectiveSender, normalizeDomainSettings } from "@/lib/autopilot";
import {
  normalizeProvider,
  providerStatus,
  sendEmailWithProvider,
  type EmailProvider,
  type SendingCredentials,
} from "./providers";
import { runPreSendGate } from "./pre-send";
import { buildOutboundMessageId, composeOutboundEmail } from "./message";

type AdminClient = ReturnType<typeof createAdminClient>;

const SENT_STATUSES = ["sent", "delivered", "opened", "clicked", "bounced", "complained"];
const SENT_WINDOW_MS = 24 * 60 * 60 * 1000;
const STALE_LOCK_MS = 15 * 60 * 1000;
const MAX_DRAFTS_SCANNED = 100;
const MAX_SENDS_PER_TICK = 25;

export type SendTickResult = {
  processed: number;
  sent: number;
  failed: number;
  held: number;
  skipped: number;
  results: Array<Record<string, unknown>>;
  disabled?: true;
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

async function claimDraft(supabase: AdminClient, draftId: string): Promise<boolean> {
  const { data } = await supabase
    .from("email_drafts")
    .update({ status: "sending" })
    .eq("id", draftId)
    .eq("status", "approved")
    .select("id")
    .maybeSingle();
  return !!data;
}

async function markFailed(
  supabase: AdminClient,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  draft: any,
  reason: string,
  provider: EmailProvider,
): Promise<void> {
  await supabase
    .from("email_drafts")
    .update({
      status: "failed",
      auto_approved: false,
      approval_required: true,
      hold_reason: reason,
    })
    .eq("id", draft.id)
    .eq("status", "sending");
  await supabase.from("email_sends").insert({
    draft_id: draft.id,
    business_id: draft.business_id,
    lead_id: draft.lead_id,
    provider,
    status: "failed",
    error: { reason },
  });
}

// Put a claimed draft back in the queue untouched, to try again on the next tick.
async function release(supabase: AdminClient, draftId: string): Promise<void> {
  await supabase
    .from("email_drafts")
    .update({ status: "approved" })
    .eq("id", draftId)
    .eq("status", "sending");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function markHeld(supabase: AdminClient, draft: any, reason: string): Promise<void> {
  await supabase
    .from("email_drafts")
    .update({
      status: "held",
      auto_approved: false,
      approval_required: true,
      hold_reason: reason,
      approved_by: null,
      approved_at: null,
      scheduled_at: null,
    })
    .eq("id", draft.id)
    .eq("status", "sending");
}

// Stop an unsent draft without creating a failed-send record. Used when the
// lead replied while this draft was queued or being claimed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function markCancelled(supabase: AdminClient, draft: any, reason: string): Promise<void> {
  await supabase
    .from("email_drafts")
    .update({
      status: "cancelled",
      auto_approved: false,
      approval_required: true,
      hold_reason: reason,
      approved_by: null,
      approved_at: null,
      scheduled_at: null,
    })
    .eq("id", draft.id)
    .eq("status", "sending");
}

async function suppressLead(supabase: AdminClient, leadId: string, reason: string): Promise<void> {
  await supabase
    .from("leads")
    .update({ status: "disqualified", disqualifier_reason: reason })
    .eq("id", leadId)
    .neq("status", "replied");
}

/**
 * Send every approved draft that is due, subject to autopilot state, daily
 * limits, the suppression list, the deterministic safety gate, and atomic
 * draft claiming so concurrent ticks never send the same email twice.
 *
 * A safety check that can't be read counts as failed: the draft goes back in the queue.
 */
export async function processApprovedDrafts(opts: { now?: Date } = {}): Promise<SendTickResult> {
  if (!sendingEnabled()) {
    return { processed: 0, sent: 0, failed: 0, held: 0, skipped: 0, results: [], disabled: true };
  }
  const supabase = createAdminClient();
  const now = opts?.now ?? new Date();
  const nowIso = now.toISOString();
  const results: Array<Record<string, unknown>> = [];
  let processed = 0;
  let sent = 0;
  let failed = 0;
  let held = 0;
  let skipped = 0;
  let sentThisTick = 0;

  // Recover drafts stuck in the claiming state after a crashed worker. They
  // are marked failed rather than retried so an already-sent email is never
  // sent twice.
  const staleBefore = new Date(now.getTime() - STALE_LOCK_MS).toISOString();
  const { data: staleRows } = await supabase
    .from("email_drafts")
    .select("id")
    .eq("status", "sending")
    .lt("updated_at", staleBefore)
    .limit(50);
  for (const row of (staleRows ?? []) as Array<{ id: string }>) {
    await supabase
      .from("email_drafts")
      .update({
        status: "failed",
        hold_reason: "worker_interrupted",
        auto_approved: false,
        approval_required: true,
      })
      .eq("id", row.id)
      .eq("status", "sending");
  }

  const { data: draftRows, error: draftError } = await supabase
    .from("email_drafts")
    .select(
      "id, business_id, lead_id, subject, body_markdown, body_html, from_name, from_email, auto_approved, scheduled_at",
    )
    .eq("status", "approved")
    // Drafts approved while sending was off have no scheduled_at, so this never picks them up.
    .lte("scheduled_at", nowIso)
    .order("scheduled_at", { ascending: true })
    .limit(MAX_DRAFTS_SCANNED);
  if (draftError) throw new Error(`load_drafts_failed: ${draftError.message}`);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const drafts = (draftRows ?? []) as any[];
  if (drafts.length === 0) {
    return { processed, sent, failed, held, skipped, results };
  }

  const leadIds = Array.from(new Set(drafts.map((d) => String(d.lead_id))));
  const businessIds = Array.from(new Set(drafts.map((d) => String(d.business_id))));
  const [{ data: leadRows }, { data: businessRows }, { data: credentialRows }] = await Promise.all([
    supabase
      .from("leads")
      .select("id, contact_email, contact_name, company_name, company_domain, status, disqualifier_reason")
      .in("id", leadIds),
    supabase
      .from("businesses")
      .select(
        "id, name, website_url, mailing_address, sender_name, sender_email, sending_paused, autopilot_enabled, autopilot_daily_email_limit, allowed_link_domains, email_provider, usesend_base_url, smtp_host, smtp_port, smtp_security, smtp_username",
      )
      .in("id", businessIds),
    supabase
      .from("business_sending_credentials")
      .select("business_id, usesend_api_key, usesend_webhook_secret, smtp_password")
      .in("business_id", businessIds),
  ]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leads = new Map<string, any>((leadRows ?? []).map((l: any) => [String(l.id), l]));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const businesses = new Map<string, any>((businessRows ?? []).map((b: any) => [String(b.id), b]));
  const credentialsByBusiness = new Map<string, SendingCredentials>(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ((credentialRows ?? []) as any[]).map((c) => [String(c.business_id), c as SendingCredentials]),
  );
  const recentSentCounts = new Map<string, number>();
  const sinceIso = new Date(now.getTime() - SENT_WINDOW_MS).toISOString();

  async function recentSentCount(businessId: string): Promise<number> {
    const cached = recentSentCounts.get(businessId);
    if (cached !== undefined) return cached;
    const { count, error } = await supabase
      .from("email_sends")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .in("status", SENT_STATUSES)
      .gte("sent_at", sinceIso);
    if (error) throw new Error(`count_sends_failed: ${error.message}`);
    const value = count ?? 0;
    recentSentCounts.set(businessId, value);
    return value;
  }

  for (const d of drafts) {
    if (sentThisTick >= MAX_SENDS_PER_TICK) break;

    const draftId = String(d.id);
    const businessId = String(d.business_id);
    const leadId = String(d.lead_id);
    const business = businesses.get(businessId);

    if (!business) {
      skipped += 1;
      results.push({ id: draftId, skipped: "business_not_found" });
      continue;
    }

    const provider = normalizeProvider(business.email_provider);
    const credentials = credentialsByBusiness.get(businessId) ?? {};
    const sendingStatus = providerStatus(business, credentials);
    if (!sendingStatus.ok) {
      skipped += 1;
      results.push({
        id: draftId,
        skipped: "provider_not_configured",
        provider,
        missing: sendingStatus.missing,
      });
      continue;
    }

    if (business.sending_paused) {
      skipped += 1;
      results.push({ id: draftId, skipped: "sending_paused" });
      continue;
    }
    if (d.auto_approved && !business.autopilot_enabled) {
      // Belt-and-braces: turning Autopilot off returns unsent automatic drafts
      // to the review queue even if a tick loaded them at the same moment.
      await supabase
        .from("email_drafts")
        .update({
          status: "pending_approval",
          auto_approved: false,
          approval_required: true,
          approved_by: null,
          approved_at: null,
          scheduled_at: null,
        })
        .eq("id", draftId)
        .eq("status", "approved");
      skipped += 1;
      results.push({ id: draftId, skipped: "autopilot_disabled" });
      continue;
    }

    const dailyLimit = clampInt(business.autopilot_daily_email_limit, 1, 200, 20);
    if ((await recentSentCount(businessId)) >= dailyLimit) {
      skipped += 1;
      results.push({ id: draftId, skipped: "daily_limit_reached" });
      continue;
    }

    if (!(await claimDraft(supabase, draftId))) {
      skipped += 1;
      results.push({ id: draftId, skipped: "not_claimable" });
      continue;
    }

    // Re-read the kill switch right after claiming. This closes the window
    // between loading the batch and sending, so "Pause everything" and turning
    // Autopilot off take effect on the very next draft in the batch.
    const { data: fresh } = await supabase
      .from("businesses")
      .select("autopilot_enabled, sending_paused")
      .eq("id", businessId)
      .maybeSingle();
    if (!fresh) {
      await release(supabase, draftId);
      skipped += 1;
      results.push({ id: draftId, skipped: "pause_check_failed" });
      continue;
    }
    if (fresh.sending_paused) {
      await release(supabase, draftId);
      skipped += 1;
      results.push({ id: draftId, skipped: "sending_paused" });
      continue;
    }
    if (d.auto_approved && !fresh.autopilot_enabled) {
      await supabase
        .from("email_drafts")
        .update({
          status: "pending_approval",
          auto_approved: false,
          approval_required: true,
          approved_by: null,
          approved_at: null,
          scheduled_at: null,
        })
        .eq("id", draftId)
        .eq("status", "sending");
      skipped += 1;
      results.push({ id: draftId, skipped: "autopilot_disabled" });
      continue;
    }

    processed += 1;

    // Re-read the lead after claiming. A reply may have arrived after the batch
    // was loaded; cancel the draft instead of sending or logging a failure.
    const { data: freshLeadRow, error: freshLeadError } = await supabase
      .from("leads")
      .select("status, disqualifier_reason")
      .eq("id", leadId)
      .maybeSingle();
    if (freshLeadError) {
      await release(supabase, draftId);
      skipped += 1;
      results.push({ id: draftId, skipped: "lead_check_failed" });
      continue;
    }
    if (!freshLeadRow) {
      await markFailed(supabase, d, "lead_not_found", provider);
      failed += 1;
      results.push({ id: draftId, error: "lead_not_found" });
      continue;
    }
    const freshLead = freshLeadRow as {
      status?: string | null;
      disqualifier_reason?: string | null;
    };
    if (freshLead.status === "replied") {
      await markCancelled(supabase, d, "stopped_on_reply");
      skipped += 1;
      results.push({ id: draftId, cancelled: "lead_replied" });
      continue;
    }

    const lead = leads.get(leadId);
    if (!lead) {
      await markFailed(supabase, d, "lead_not_found", provider);
      failed += 1;
      results.push({ id: draftId, error: "lead_not_found" });
      continue;
    }
    if (freshLead.status === "disqualified") {
      const reason = `lead_disqualified${freshLead.disqualifier_reason ? `:${freshLead.disqualifier_reason}` : ""}`;
      await markFailed(supabase, d, reason, provider);
      failed += 1;
      results.push({ id: draftId, error: reason });
      continue;
    }

    const to = String(lead.contact_email ?? "").trim().toLowerCase();
    if (!to) {
      await markFailed(supabase, d, "missing_recipient_email", provider);
      failed += 1;
      results.push({ id: draftId, error: "missing_recipient_email" });
      continue;
    }

    // Suppression list: opt-outs, bounces, and complaints are permanent.
    const { data: suppressed, error: suppressionError } = await supabase
      .from("unsubscribes")
      .select("id, reason")
      .eq("business_id", businessId)
      .eq("email", to)
      .maybeSingle();
    if (suppressionError) {
      await release(supabase, draftId);
      skipped += 1;
      results.push({ id: draftId, skipped: "suppression_check_failed" });
      continue;
    }
    if (suppressed) {
      const reason = `suppressed:${(suppressed as { reason?: string | null }).reason ?? "unsubscribed"}`;
      await markFailed(supabase, d, reason, provider);
      await suppressLead(supabase, leadId, reason);
      failed += 1;
      results.push({ id: draftId, error: reason });
      continue;
    }

    // First-touch only: never send a second initial email to the same lead.
    const { data: priorSends, error: priorSendsError } = await supabase
      .from("email_sends")
      .select("id")
      .eq("lead_id", leadId)
      .in("status", SENT_STATUSES)
      .limit(1);
    if (priorSendsError) {
      await release(supabase, draftId);
      skipped += 1;
      results.push({ id: draftId, skipped: "prior_send_check_failed" });
      continue;
    }
    if (priorSends.length > 0) {
      await markFailed(supabase, d, "already_contacted", provider);
      failed += 1;
      results.push({ id: draftId, error: "already_contacted" });
      continue;
    }

    const sender = effectiveSender(business);
    const gate = runPreSendGate({
      subject: String(d.subject ?? ""),
      bodyMarkdown: String(d.body_markdown ?? ""),
      recipientEmail: to,
      recipientCompanyDomain: lead.company_domain ?? null,
      senderEmail: sender.email,
      senderName: sender.name,
      websiteUrl: business.website_url ?? null,
      allowedLinkDomains: normalizeDomainSettings(business.allowed_link_domains),
      mailingAddress: business.mailing_address ?? null,
    });
    if (!gate.ok) {
      const reason = gate.reasons.join("; ");
      if (d.auto_approved) {
        await markHeld(supabase, d, reason);
        held += 1;
        results.push({ id: draftId, held: true, reasons: gate.reasons });
      } else {
        await markFailed(supabase, d, reason, provider);
        failed += 1;
        results.push({ id: draftId, error: "pre_send_check_failed", reasons: gate.reasons });
      }
      continue;
    }

    const token = randomUUID();
    const baseUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
    const unsubscribeUrl = `${baseUrl}/unsubscribe/${token}?b=${encodeURIComponent(businessId)}&e=${encodeURIComponent(to)}`;
    const oneClickUnsubscribeUrl = `${baseUrl}/api/unsubscribe?b=${encodeURIComponent(businessId)}&e=${encodeURIComponent(to)}&t=${token}`;
    const { html, text } = composeOutboundEmail({
      subject: String(d.subject ?? ""),
      bodyMarkdown: String(d.body_markdown ?? ""),
      businessName: String(business.name ?? ""),
      mailingAddress: String(business.mailing_address ?? ""),
      unsubscribeUrl,
    });

    // Final checks immediately before the provider call close most of the
    // window between loading the batch and sending after a reply arrives.
    // record_lead_reply cancels queued drafts (including a claimed 'sending'
    // draft) and sets the lead to 'replied' in one transaction.
    const [
      { data: finalLeadRow, error: finalLeadError },
      { data: finalDraftRow, error: finalDraftError },
    ] = await Promise.all([
      supabase.from("leads").select("status").eq("id", leadId).maybeSingle(),
      supabase.from("email_drafts").select("status").eq("id", draftId).maybeSingle(),
    ]);
    if (finalLeadError || finalDraftError) {
      await release(supabase, draftId);
      skipped += 1;
      results.push({ id: draftId, skipped: "final_check_failed" });
      continue;
    }
    if (!finalLeadRow) {
      await markFailed(supabase, d, "lead_not_found", provider);
      failed += 1;
      results.push({ id: draftId, error: "lead_not_found" });
      continue;
    }
    if (
      (finalLeadRow as { status?: string | null }).status === "replied" ||
      (finalDraftRow as { status?: string | null } | null)?.status !== "sending"
    ) {
      await markCancelled(supabase, d, "stopped_on_reply");
      skipped += 1;
      results.push({ id: draftId, cancelled: "lead_replied" });
      continue;
    }

    const rfcMessageId = buildOutboundMessageId(draftId, sender.email);

    try {
      const sendData = await sendEmailWithProvider({
        business,
        credentials,
        message: {
          fromName: sender.name,
          fromEmail: sender.email,
          to,
          subject: String(d.subject ?? ""),
          html,
          text,
          headers: {
            "List-Unsubscribe": `<${oneClickUnsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
          idempotencyKey: `f09-draft-${draftId}`,
          messageId: rfcMessageId,
        },
      });

      const sentAt = new Date().toISOString();
      const { error: sendRowError } = await supabase.from("email_sends").insert({
        draft_id: draftId,
        business_id: businessId,
        lead_id: leadId,
        provider: sendData.provider,
        provider_message_id: sendData.providerMessageId,
        status: "sent",
        sent_at: sentAt,
        rfc_message_id: rfcMessageId,
        to_email: to,
      });
      await supabase.from("email_drafts").update({ status: "sent" }).eq("id", draftId);
      await supabase
        .from("leads")
        .update({ status: "contacted" })
        .eq("id", leadId)
        .in("status", ["new", "qualified"]);

      recentSentCounts.set(businessId, (recentSentCounts.get(businessId) ?? 0) + 1);
      sent += 1;
      sentThisTick += 1;
      results.push({
        id: draftId,
        ok: true,
        provider: sendData.provider,
        message_id: sendData.providerMessageId,
        ...(sendRowError ? { warning: `email_sends_insert_failed:${sendRowError.message}` } : {}),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await markFailed(supabase, d, message, provider);
      failed += 1;
      results.push({ id: draftId, provider, error: message });
    }
  }

  return { processed, sent, failed, held, skipped, results };
}
