import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { pollImapReplies } from "@/lib/email/imap";

/**
 * Internal poller for IMAP reply mailboxes, called by the `reply-tick` Edge
 * Function every minute. Authorized via INTERNAL_AGENT_TICK_SECRET.
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${env.INTERNAL_AGENT_TICK_SECRET}`;
  if (auth !== expected) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const result = await pollImapReplies(createAdminClient());
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export const maxDuration = 60;
