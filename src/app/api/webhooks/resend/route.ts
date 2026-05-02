import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";

/**
 * Resend webhook receiver.
 * Updates email_sends rows based on delivery / open / click / bounce / complaint events.
 *
 * Resend signs requests using Svix-style headers. We verify HMAC if RESEND_WEBHOOK_SECRET is set.
 */
export async function POST(req: Request) {
  const raw = await req.text();

  if (env.RESEND_WEBHOOK_SECRET) {
    const id = req.headers.get("svix-id") ?? "";
    const ts = req.headers.get("svix-timestamp") ?? "";
    const sig = req.headers.get("svix-signature") ?? "";
    if (!verifySvix(id, ts, raw, sig, env.RESEND_WEBHOOK_SECRET)) {
      return NextResponse.json({ error: "bad_signature" }, { status: 401 });
    }
  }

  const event = JSON.parse(raw) as { type: string; data: { email_id?: string; [k: string]: unknown } };
  const messageId = event.data?.email_id as string | undefined;
  if (!messageId) return NextResponse.json({ ok: true, skipped: "no_message_id" });

  const supabase = createAdminClient();
  const now = new Date().toISOString();
  const update: Record<string, unknown> = {};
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
      break;
    case "email.complained":
      update.status = "complained";
      update.complained_at = now;
      break;
    default:
      return NextResponse.json({ ok: true, ignored: event.type });
  }

  await supabase.from("email_sends").update(update).eq("provider_message_id", messageId);
  return NextResponse.json({ ok: true });
}

function verifySvix(id: string, ts: string, body: string, sigHeader: string, secret: string): boolean {
  // sigHeader format: "v1,<base64>" possibly multiple
  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const toSign = `${id}.${ts}.${body}`;
  const expected = crypto.createHmac("sha256", secretBytes).update(toSign).digest("base64");
  const sigs = sigHeader.split(" ").map((s) => s.split(",")[1]);
  return sigs.some((s) => safeEqual(s, expected));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
