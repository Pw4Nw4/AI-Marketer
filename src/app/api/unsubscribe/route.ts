import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One-click List-Unsubscribe endpoint. Mail clients POST here when the reader
 * presses their built-in unsubscribe button. Records the opt-out immediately.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const businessId = url.searchParams.get("b") ?? "";
  const email = url.searchParams.get("e") ?? "";
  const token = url.searchParams.get("t") ?? "";

  if (!UUID_RE.test(businessId) || !email || email.length > 320 || !email.includes("@")) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { error } = await supabase.rpc("record_unsubscribe", {
    p_business_id: businessId,
    p_email: email,
    p_token: token.slice(0, 200) || randomUUID(),
    p_reason: "one_click_unsubscribe",
  });
  if (error) return NextResponse.json({ error: "unsubscribe_failed" }, { status: 500 });

  return NextResponse.json({ ok: true, unsubscribed: true });
}
