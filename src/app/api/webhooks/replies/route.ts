import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEnvValue } from "@/lib/env";
import { ingestInboundReply, parseReplyWebhookPayload } from "@/lib/email/replies";

/**
 * Generic inbound reply webhook.
 * Point any inbound parser (Postmark, SendGrid Inbound Parse, a custom bridge)
 * here with the shared REPLY_WEBHOOK_SECRET. It normalizes common payload shapes,
 * matches the sender to a contacted lead, classifies the reply, cancels follow-
 * up drafts, and returns the stored result.
 */
export async function POST(req: Request) {
  const secret = getEnvValue("REPLY_WEBHOOK_SECRET") ?? "";
  if (!secret) {
    return NextResponse.json({ error: "reply_webhook_not_configured" }, { status: 503 });
  }

  const headerSecret = req.headers.get("x-reply-webhook-secret") ?? "";
  const bearer = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const querySecret = new URL(req.url).searchParams.get("secret") ?? "";
  const authorized = [headerSecret, bearer, querySecret].some((candidate) =>
    timingSafeEqual(candidate, secret),
  );
  if (!authorized) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 1_000_000) {
    return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const input = parseReplyWebhookPayload(body as Record<string, unknown>);
    const supabase = createAdminClient();
    const result = await ingestInboundReply(supabase, input);
    return NextResponse.json({ ok: true, reply: result });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

function timingSafeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const aBytes = Buffer.from(a);
  const bBytes = Buffer.from(b);
  if (aBytes.length !== bBytes.length) return false;
  return crypto.timingSafeEqual(aBytes, bBytes);
}
