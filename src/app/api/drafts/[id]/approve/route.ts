import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { effectiveSender, normalizeDomainSettings } from "@/lib/autopilot";
import { runPreSendGate } from "@/lib/email/pre-send";
import { sendingEnabled } from "@/lib/env";
import { loadSendingCredentials, providerStatus } from "@/lib/email/providers";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data: draftRow } = await supabase
    .from("email_drafts")
    .select("id, business_id, lead_id, subject, body_markdown, status, scheduled_at")
    .eq("id", id)
    .maybeSingle();
  if (!draftRow) return NextResponse.json({ error: "not_found" }, { status: 404 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const draft = draftRow as any;
  if (draft.status !== "pending_approval" && draft.status !== "held") {
    return NextResponse.json(
      { error: "not_reviewable", status: draft.status, message: `This draft is already ${draft.status}.` },
      { status: 409 },
    );
  }

  const [{ data: businessRow }, { data: leadRow }] = await Promise.all([
    supabase.from("businesses").select("*").eq("id", draft.business_id).maybeSingle(),
    supabase
      .from("leads")
      .select("id, contact_email, company_domain, status, disqualifier_reason")
      .eq("id", draft.lead_id)
      .maybeSingle(),
  ]);
  if (!businessRow || !leadRow) return NextResponse.json({ error: "not_found" }, { status: 404 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const business = businessRow as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lead = leadRow as any;

  if (lead.status === "replied") {
    return NextResponse.json(
      { error: "lead_replied", message: "This lead has replied. Do not send another cold email." },
      { status: 422 },
    );
  }
  if (lead.status === "disqualified") {
    return NextResponse.json(
      {
        error: "lead_disqualified",
        message: `This lead is disqualified${lead.disqualifier_reason ? ` (${lead.disqualifier_reason})` : ""}.`,
      },
      { status: 422 },
    );
  }

  const to = String(lead.contact_email ?? "").trim().toLowerCase();
  if (to) {
    const { data: suppressed, error: suppressionError } = await supabase
      .from("unsubscribes")
      .select("id, reason")
      .eq("business_id", draft.business_id)
      .eq("email", to)
      .maybeSingle();
    if (suppressionError) {
      return NextResponse.json({ error: suppressionError.message }, { status: 500 });
    }
    if (suppressed) {
      return NextResponse.json(
        {
          error: "recipient_suppressed",
          message: `This recipient is on the do-not-email list (${(suppressed as { reason?: string }).reason ?? "unsubscribed"}).`,
        },
        { status: 422 },
      );
    }
  }

  const sending = sendingEnabled();
  const sender = effectiveSender(business);
  const gate = runPreSendGate({
    subject: String(draft.subject ?? ""),
    bodyMarkdown: String(draft.body_markdown ?? ""),
    recipientEmail: to || null,
    recipientCompanyDomain: lead.company_domain ?? null,
    senderEmail: sender.email,
    senderName: sender.name,
    websiteUrl: business.website_url ?? null,
    allowedLinkDomains: normalizeDomainSettings(business.allowed_link_domains),
    mailingAddress: business.mailing_address ?? null,
  });
  const reasons = [...gate.reasons];
  const sendingStatus = providerStatus(business, await loadSendingCredentials(draft.business_id));
  if (!sendingStatus.ok) reasons.push(sendingStatus.reason ?? "email_sending_not_configured");
  // With sending off, approving only marks the draft ready to deliver by hand.
  if (sending && reasons.length > 0) {
    return NextResponse.json(
      {
        error: "pre_send_check_failed",
        reasons,
        message: `This draft cannot be sent yet: ${reasons.join("; ")}`,
      },
      { status: 422 },
    );
  }

  const now = new Date().toISOString();
  // No scheduled_at while sending is off, so turning it on later doesn't email everything
  // approved in the meantime: the send worker only takes drafts that have one.
  const scheduledAt = !sending
    ? null
    : draft.scheduled_at && new Date(String(draft.scheduled_at)).getTime() > Date.now()
      ? String(draft.scheduled_at)
      : now;

  const { data, error } = await supabase
    .from("email_drafts")
    .update({
      status: "approved",
      approved_by: user.id,
      approved_at: now,
      auto_approved: false,
      approval_required: true,
      hold_reason: null,
      scheduled_at: scheduledAt,
    })
    .eq("id", id)
    .in("status", ["pending_approval", "held"])
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "not_found_or_already_processed" }, { status: 409 });
  return NextResponse.json({ ok: true, scheduled_at: scheduledAt });
}
