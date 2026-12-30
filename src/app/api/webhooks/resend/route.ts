import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { env, getEnvValue } from "@/lib/env";
import type { Json, TablesUpdate } from "@/lib/supabase/types";
import { ingestInboundReply } from "@/lib/email/replies";

type ResendEvent = {
  type: string;
  data: {
    email_id?: string;
    to?: string | string[] | null;
    [key: string]: unknown;
  };
};

/**
 * Resend webhook receiver.
 * Updates email_sends rows for delivery / open / click / bounce / complaint
 * events and adds bounced or complaining recipients to the suppression list.
 *
 * Resend signs requests using Svix-style headers. Without RESEND_WEBHOOK_SECRET every
 * request is refused, since it could not be verified.
 */
export async function POST(req: Request) {
  const raw = await req.text();

  const id = req.headers.get("svix-id") ?? "";
  const ts = req.headers.get("svix-timestamp") ?? "";
  const sig = req.headers.get("svix-signature") ?? "";
  if (!env.RESEND_WEBHOOK_SECRET || !verifySvix(id, ts, raw, sig, env.RESEND_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: "bad_signature" }, { status: 401 });
  }

  let event: ResendEvent;
  try {
    event = JSON.parse(raw) as ResendEvent;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  // Inbound replies: the webhook carries metadata, so fetch the received
  // email (body + headers) from Resend's Receiving API before classifying it.
  if (event.type === "email.received") {
    const emailId = typeof event.data?.email_id === "string" ? event.data.email_id : null;
    if (!emailId) return NextResponse.json({ ok: true, skipped: "no_email_id" });
    const received = await fetchResendReceivedEmail(emailId);
    const data = event.data as Record<string, unknown>;
    try {
      const result = await ingestInboundReply(createAdminClient(), {
        provider: "resend",
        from: received?.from ?? data.from,
        to: received?.to ?? data.to,
        cc: received?.cc ?? data.cc,
        subject: asString(received?.subject) ?? asString(data.subject) ?? "",
        text: asString(received?.text) ?? asString(data.text) ?? "",
        html: asString(received?.html) ?? asString(data.html) ?? "",
        messageId:
          asString(received?.message_id) ??
          asString(received?.messageId) ??
          asString(data.message_id) ??
          null,
        inReplyTo: received?.in_reply_to ?? received?.inReplyTo ?? data.in_reply_to ?? null,
        references: received?.references ?? data.references ?? null,
        headers: received?.headers ?? data.headers ?? null,
        receivedAt:
          asString(received?.created_at) ?? asString(data.created_at) ?? null,
      });
      return NextResponse.json({ ok: true, reply: result });
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : String(err) },
        { status: 500 },
      );
    }
  }

  const messageId = event.data?.email_id;
  if (!messageId) return NextResponse.json({ ok: true, skipped: "no_message_id" });

  const now = new Date().toISOString();
  const update: TablesUpdate<"email_sends"> = {};
  let suppressReason: "bounce" | "complaint" | null = null;

  switch (event.type) {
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
      suppressReason = "bounce";
      break;
    case "email.complained":
      update.status = "complained";
      update.complained_at = now;
      suppressReason = "complaint";
      break;
    case "email.failed":
      update.status = "failed";
      update.error = { reason: "resend_delivery_failed", event: event.data as Json };
      break;
    default:
      return NextResponse.json({ ok: true, ignored: event.type });
  }

  const supabase = createAdminClient();
  const { data: sendRow } = await supabase
    .from("email_sends")
    .update(update)
    .eq("provider_message_id", messageId)
    .select("id, business_id, lead_id")
    .maybeSingle();
  if (!sendRow) return NextResponse.json({ ok: true, unmatched: true });

  if (suppressReason) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const row = sendRow as any;
    const { data: leadRow } = await supabase
      .from("leads")
      .select("contact_email, status")
      .eq("id", row.lead_id)
      .maybeSingle();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lead = leadRow as any;
    const eventTo = Array.isArray(event.data.to) ? event.data.to[0] : event.data.to;
    const email = (lead?.contact_email as string | undefined) ?? (typeof eventTo === "string" ? eventTo : null);

    if (email) {
      await supabase.rpc("record_unsubscribe", {
        p_business_id: row.business_id,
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
        .eq("id", row.lead_id);
    }
  }

  return NextResponse.json({ ok: true });
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

async function fetchResendReceivedEmail(
  emailId: string,
): Promise<Record<string, unknown> | null> {
  const apiKey = getEnvValue("RESEND_API_KEY");
  if (!apiKey) return null;
  try {
    const res = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Record<string, unknown>;
    const nested = json.data;
    return nested && typeof nested === "object" && !Array.isArray(nested)
      ? (nested as Record<string, unknown>)
      : json;
  } catch {
    return null;
  }
}

function verifySvix(id: string, ts: string, body: string, sigHeader: string, secret: string): boolean {
  if (!id || !ts || !sigHeader) return false;
  const timestamp = Number(ts);
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;

  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const toSign = `${id}.${ts}.${body}`;
  const expected = crypto.createHmac("sha256", secretBytes).update(toSign).digest("base64");
  const sigs = sigHeader
    .split(" ")
    .map((part) => {
      const comma = part.indexOf(",");
      return comma >= 0 ? part.slice(comma + 1) : "";
    })
    .filter(Boolean);
  return sigs.some((sig) => safeEqual(sig, expected));
}

function safeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const aBytes = Buffer.from(a);
  const bBytes = Buffer.from(b);
  if (aBytes.length !== bBytes.length) return false;
  return crypto.timingSafeEqual(aBytes, bBytes);
}
