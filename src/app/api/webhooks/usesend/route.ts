import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json, TablesUpdate } from "@/lib/supabase/types";
import { getEnvValue } from "@/lib/env";

type UseSendEvent = {
  type?: string;
  data?: {
    id?: string;
    to?: string[] | string | null;
    bounce?: { type?: string; subType?: string; message?: string } | null;
    failed?: { reason?: string } | null;
    suppression?: { type?: string; reason?: string } | null;
    [key: string]: unknown;
  };
};

/**
 * useSend webhook receiver.
 * Verifies X-UseSend-Signature (HMAC-SHA256 of `${timestamp}.${rawBody}` with
 * a "v1=" prefix) using the business's saved signing secret or the
 * USESEND_WEBHOOK_SECRET server variable. Updates email_sends rows and adds
 * hard-bounced or complaining recipients to the suppression list.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-usesend-signature") ?? "";
  const timestamp = req.headers.get("x-usesend-timestamp") ?? "";

  let event: UseSendEvent;
  try {
    event = JSON.parse(raw) as UseSendEvent;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const type = event.type ?? req.headers.get("x-usesend-event") ?? "";
  const messageId = event.data?.id;
  const supabase = createAdminClient();
  const envSecret = getEnvValue("USESEND_WEBHOOK_SECRET") ?? null;

  if (type === "webhook.test") {
    if (!envSecret) return NextResponse.json({ ok: true, test: true, verified: false });
    if (!verifyUseSendSignature(timestamp, raw, signature, envSecret)) {
      return NextResponse.json({ error: "bad_signature" }, { status: 401 });
    }
    return NextResponse.json({ ok: true, test: true, verified: true });
  }

  if (!messageId) return NextResponse.json({ ok: true, skipped: "no_message_id" });

  const { data: sendRowData } = await supabase
    .from("email_sends")
    .select("id, business_id, lead_id")
    .eq("provider_message_id", messageId)
    .eq("provider", "usesend")
    .maybeSingle();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sendRow = sendRowData as any;

  const secrets: string[] = [];
  if (envSecret) secrets.push(envSecret);
  if (sendRow?.business_id) {
    const { data: credRow } = await supabase
      .from("business_sending_credentials")
      .select("usesend_webhook_secret")
      .eq("business_id", sendRow.business_id)
      .maybeSingle();
    const businessSecret = (credRow as { usesend_webhook_secret?: string | null } | null)
      ?.usesend_webhook_secret;
    if (businessSecret) secrets.push(businessSecret);
  }

  if (secrets.length === 0) {
    return NextResponse.json({ error: "webhook_secret_not_configured" }, { status: 401 });
  }
  if (!secrets.some((secret) => verifyUseSendSignature(timestamp, raw, signature, secret))) {
    return NextResponse.json({ error: "bad_signature" }, { status: 401 });
  }
  if (!sendRow) return NextResponse.json({ ok: true, unmatched: true });

  const now = new Date().toISOString();
  const update: TablesUpdate<"email_sends"> = {};
  let suppressReason: "bounce" | "complaint" | null = null;

  switch (type) {
    case "email.delivered":
      update.status = "delivered";
      update.delivered_at = now;
      break;
    case "email.opened":
      update.status = "opened";
      update.opened_at = now;
      break;
    case "email.clicked":
      update.status = "clicked";
      update.clicked_at = now;
      break;
    case "email.bounced":
      update.status = "bounced";
      update.bounced_at = now;
      update.error = { reason: "usesend_bounced", bounce: event.data?.bounce ?? null };
      if ((event.data?.bounce?.type ?? "").toLowerCase() === "permanent") {
        suppressReason = "bounce";
      }
      break;
    case "email.complained":
      update.status = "complained";
      update.complained_at = now;
      suppressReason = "complaint";
      break;
    case "email.failed":
    case "email.rejected":
    case "email.rendering_failure":
      update.status = "failed";
      update.error = {
        reason: `usesend_${type.replace(".", "_")}`,
        event: (event.data ?? null) as Json,
      };
      break;
    case "email.suppressed": {
      update.status = "failed";
      update.error = { reason: "usesend_suppressed", event: (event.data ?? null) as Json };
      const suppressionType = (event.data?.suppression?.type ?? "").toLowerCase();
      if (suppressionType === "bounce") suppressReason = "bounce";
      if (suppressionType === "complaint") suppressReason = "complaint";
      break;
    }
    case "email.sent":
    case "email.queued":
    case "email.delivery_delayed":
    case "email.cancelled":
      return NextResponse.json({ ok: true, ignored: type });
    default:
      return NextResponse.json({ ok: true, ignored: type || "unknown" });
  }

  const { error: updateError } = await supabase
    .from("email_sends")
    .update(update)
    .eq("id", sendRow.id);
  if (updateError) {
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }

  if (suppressReason) {
    const { data: leadRow } = await supabase
      .from("leads")
      .select("contact_email, status")
      .eq("id", sendRow.lead_id)
      .maybeSingle();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lead = leadRow as any;
    const eventTo = Array.isArray(event.data?.to) ? event.data?.to[0] : event.data?.to;
    const email =
      (lead?.contact_email as string | undefined) ??
      (typeof eventTo === "string" ? eventTo : null);

    if (email) {
      await supabase.rpc("record_unsubscribe", {
        p_business_id: sendRow.business_id,
        p_email: email,
        p_token: crypto.randomUUID(),
        p_reason: suppressReason,
      });
    }
    if (lead && lead.status !== "replied") {
      await supabase
        .from("leads")
        .update({
          status: "disqualified",
          disqualifier_reason: suppressReason === "bounce" ? "email_bounced" : "spam_complaint",
        })
        .eq("id", sendRow.lead_id);
    }
  }

  return NextResponse.json({ ok: true });
}

function verifyUseSendSignature(
  timestamp: string,
  body: string,
  sigHeader: string,
  secret: string,
): boolean {
  if (!timestamp || !sigHeader) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 5 * 60 * 1000) return false;
  const expected = `v1=${crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex")}`;
  return safeEqual(sigHeader, expected);
}

function safeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const aBytes = Buffer.from(a);
  const bBytes = Buffer.from(b);
  if (aBytes.length !== bBytes.length) return false;
  return crypto.timingSafeEqual(aBytes, bBytes);
}
