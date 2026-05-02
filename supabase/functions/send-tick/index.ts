// deno-lint-ignore-file no-explicit-any
// Supabase Edge Function: send-tick
//
// Scheduled by pg_cron every 1 minute. Picks up email_drafts where
// status='approved' and scheduled_at <= now(), sends each via Resend, records
// the send in email_sends, and flips the draft to 'sent' (or 'failed').
//
// Honors the unsubscribes table: any draft addressed to an unsubscribed email
// is marked 'failed' with error.reason='unsubscribed' and skipped.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const DEFAULT_FROM_EMAIL = Deno.env.get("DEFAULT_FROM_EMAIL") ?? "hello@example.com";
const DEFAULT_FROM_NAME = Deno.env.get("DEFAULT_FROM_NAME") ?? "AI Marketer";
const APP_URL = Deno.env.get("APP_URL") ?? "http://localhost:3000";

const BATCH_SIZE = 50;

Deno.serve(async () => {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: drafts, error } = await supabase
    .from("email_drafts")
    .select(
      `id, business_id, lead_id, subject, body_html, body_markdown, from_name, from_email,
       lead:leads(contact_email, contact_name)`,
    )
    .eq("status", "approved")
    .lte("scheduled_at", new Date().toISOString())
    .limit(BATCH_SIZE);

  if (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 500 });
  }
  if (!drafts || drafts.length === 0) {
    return new Response(JSON.stringify({ ok: true, processed: 0 }));
  }

  const results: any[] = [];
  for (const d of drafts as any[]) {
    const to = d.lead?.contact_email as string | undefined;
    if (!to) {
      await markFailed(supabase, d, "no_recipient_email");
      results.push({ id: d.id, error: "no_recipient_email" });
      continue;
    }

    // Unsubscribe check
    const { data: unsub } = await supabase
      .from("unsubscribes")
      .select("id")
      .eq("business_id", d.business_id)
      .eq("email", to.toLowerCase())
      .maybeSingle();
    if (unsub) {
      await markFailed(supabase, d, "unsubscribed");
      results.push({ id: d.id, error: "unsubscribed" });
      continue;
    }

    const fromEmail = d.from_email ?? DEFAULT_FROM_EMAIL;
    const fromName = d.from_name ?? DEFAULT_FROM_NAME;

    // Append unsubscribe link to HTML.
    const token = crypto.randomUUID();
    const unsubUrl = `${APP_URL}/unsubscribe/${token}?b=${d.business_id}&e=${encodeURIComponent(to)}`;
    const html = `${d.body_html}\n<hr style="margin-top:24px;border:none;border-top:1px solid #eee"/>\n<p style="font-size:12px;color:#888">Not interested? <a href="${unsubUrl}">Unsubscribe</a>.</p>`;

    try {
      const sendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: `${fromName} <${fromEmail}>`,
          to,
          subject: d.subject,
          html,
        }),
      });
      const json: any = await sendRes.json();
      if (!sendRes.ok) {
        await markFailed(supabase, d, json?.message ?? "resend_error", json);
        results.push({ id: d.id, error: json?.message ?? "resend_error" });
        continue;
      }

      await supabase.from("email_sends").insert({
        draft_id: d.id,
        business_id: d.business_id,
        lead_id: d.lead_id,
        provider: "resend",
        provider_message_id: json.id ?? null,
        status: "sent",
        sent_at: new Date().toISOString(),
      });
      await supabase
        .from("email_drafts")
        .update({ status: "sent" })
        .eq("id", d.id);
      await supabase
        .from("leads")
        .update({ status: "contacted" })
        .eq("id", d.lead_id)
        .neq("status", "replied");
      results.push({ id: d.id, ok: true, message_id: json.id });
    } catch (e) {
      await markFailed(supabase, d, e instanceof Error ? e.message : String(e));
      results.push({ id: d.id, error: e instanceof Error ? e.message : String(e) });
    }
  }

  return new Response(JSON.stringify({ ok: true, processed: results.length, results }), {
    headers: { "content-type": "application/json" },
  });
});

async function markFailed(supabase: any, draft: any, reason: string, extra?: unknown) {
  await supabase.from("email_drafts").update({ status: "failed" }).eq("id", draft.id);
  await supabase.from("email_sends").insert({
    draft_id: draft.id,
    business_id: draft.business_id,
    lead_id: draft.lead_id,
    provider: "resend",
    status: "failed",
    error: { reason, extra },
  });
}
