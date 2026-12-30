import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAutopilotReadiness, normalizeDomainSettings } from "@/lib/autopilot";
import { loadSendingCredentials } from "@/lib/email/providers";
import { imapStatus } from "@/lib/email/imap";
import { sendingEnabled } from "@/lib/env";
import type { TablesUpdate } from "@/lib/supabase/types";

const httpUrl = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((value) => /^https?:\/\//i.test(value), { message: "Use an http or https URL" });

const Body = z.object({
  business_id: z.string().uuid(),
  autopilot_enabled: z.boolean().optional(),
  sending_paused: z.boolean().optional(),
  autopilot_daily_email_limit: z.number().int().min(1).max(200).optional(),
  autopilot_min_fit_score: z.number().int().min(0).max(100).optional(),
  mailing_address: z.string().max(600).nullable().optional(),
  sender_name: z.string().max(120).nullable().optional(),
  sender_email: z.union([z.string().email().max(320), z.literal("")]).nullable().optional(),
  allowed_link_domains: z.array(z.string()).optional(),

  email_provider: z.enum(["resend", "usesend", "smtp"]).optional(),
  usesend_base_url: z.union([httpUrl, z.literal("")]).nullable().optional(),
  usesend_api_key: z.string().max(1000).nullable().optional(),
  usesend_webhook_secret: z.string().max(1000).nullable().optional(),
  smtp_host: z.string().max(255).nullable().optional(),
  smtp_port: z.number().int().min(1).max(65535).optional(),
  smtp_security: z.enum(["starttls", "tls", "none"]).optional(),
  smtp_username: z.string().max(320).nullable().optional(),
  smtp_password: z.string().max(1000).nullable().optional(),

  imap_enabled: z.boolean().optional(),
  imap_host: z.string().max(255).nullable().optional(),
  imap_port: z.number().int().min(1).max(65535).optional(),
  imap_security: z.enum(["tls", "starttls", "none"]).optional(),
  imap_username: z.string().max(320).nullable().optional(),
  imap_mailbox: z.string().max(120).nullable().optional(),
  imap_password: z.string().max(1000).nullable().optional(),
});

/**
 * Update F09 Reach sending settings and toggle Autopilot / the pause switch.
 * Turning Autopilot on requires a ready sender, provider credentials, search
 * key, active ICP, and mailing address. Turning it off immediately returns
 * unsent auto-approved drafts to the human review queue.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  if (!sendingEnabled()) {
    return NextResponse.json(
      { error: "sending_disabled", message: "Email sending is off on this server." },
      { status: 403 },
    );
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body", details: parsed.error.flatten() }, { status: 400 });
  }
  const data = parsed.data;

  const { data: business } = await supabase
    .from("businesses")
    .select("*")
    .eq("id", data.business_id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!business) return NextResponse.json({ error: "not_found" }, { status: 404 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const current = business as any;
  const update: TablesUpdate<"businesses"> = {};

  if (data.autopilot_daily_email_limit !== undefined) {
    update.autopilot_daily_email_limit = data.autopilot_daily_email_limit;
  }
  if (data.autopilot_min_fit_score !== undefined) {
    update.autopilot_min_fit_score = data.autopilot_min_fit_score;
  }
  if (data.mailing_address !== undefined) {
    update.mailing_address = data.mailing_address?.trim() || null;
  }
  if (data.sender_name !== undefined) {
    update.sender_name = data.sender_name?.trim() || null;
  }
  if (data.sender_email !== undefined) {
    update.sender_email = data.sender_email?.trim().toLowerCase() || null;
  }
  if (data.allowed_link_domains !== undefined) {
    update.allowed_link_domains = normalizeDomainSettings(data.allowed_link_domains);
  }
  if (data.email_provider !== undefined) {
    update.email_provider = data.email_provider;
  }
  if (data.usesend_base_url !== undefined) {
    update.usesend_base_url =
      data.usesend_base_url?.trim().replace(/\/+$/, "").replace(/\/api(?:\/v1)?$/i, "") || null;
  }
  if (data.smtp_host !== undefined) {
    update.smtp_host = data.smtp_host?.trim() || null;
  }
  if (data.smtp_port !== undefined) {
    update.smtp_port = data.smtp_port;
  }
  if (data.smtp_security !== undefined) {
    update.smtp_security = data.smtp_security;
  }
  if (data.smtp_username !== undefined) {
    update.smtp_username = data.smtp_username?.trim() || null;
  }
  if (data.imap_enabled !== undefined) {
    update.imap_enabled = data.imap_enabled;
  }
  if (data.imap_host !== undefined) {
    update.imap_host = data.imap_host?.trim() || null;
  }
  if (data.imap_port !== undefined) {
    update.imap_port = data.imap_port;
  }
  if (data.imap_security !== undefined) {
    update.imap_security = data.imap_security;
  }
  if (data.imap_username !== undefined) {
    update.imap_username = data.imap_username?.trim() || null;
  }
  if (data.imap_mailbox !== undefined) {
    update.imap_mailbox = data.imap_mailbox?.trim() || null;
  }

  // Secrets are stored in a separate service-role-only table. Undefined means
  // "leave unchanged"; null or an empty value clears the saved secret.
  const credUpdate: Record<string, string | null> = {};
  if (data.usesend_api_key !== undefined) {
    credUpdate.usesend_api_key = data.usesend_api_key?.trim() || null;
  }
  if (data.usesend_webhook_secret !== undefined) {
    credUpdate.usesend_webhook_secret = data.usesend_webhook_secret?.trim() || null;
  }
  if (data.smtp_password !== undefined) {
    credUpdate.smtp_password =
      data.smtp_password && data.smtp_password.trim() ? data.smtp_password : null;
  }
  if (data.imap_password !== undefined) {
    credUpdate.imap_password =
      data.imap_password && data.imap_password.trim() ? data.imap_password : null;
  }

  const existingCredentials = await loadSendingCredentials(data.business_id);
  const nextCredentials = {
    usesend_api_key:
      credUpdate.usesend_api_key !== undefined
        ? credUpdate.usesend_api_key
        : existingCredentials.usesend_api_key,
    usesend_webhook_secret:
      credUpdate.usesend_webhook_secret !== undefined
        ? credUpdate.usesend_webhook_secret
        : existingCredentials.usesend_webhook_secret,
    smtp_password:
      credUpdate.smtp_password !== undefined
        ? credUpdate.smtp_password
        : existingCredentials.smtp_password,
    imap_password:
      credUpdate.imap_password !== undefined
        ? credUpdate.imap_password
        : existingCredentials.imap_password,
  };

  const wasEnabled = !!current.autopilot_enabled;
  const nextEnabled = data.autopilot_enabled ?? wasEnabled;
  let nextPaused = data.sending_paused ?? !!current.sending_paused;

  // Turning Autopilot off also clears any pause state so a later enable starts
  // from a clean, active state.
  if (data.autopilot_enabled === false) nextPaused = false;
  update.autopilot_enabled = nextEnabled;
  update.sending_paused = nextPaused;
  if (nextEnabled && !wasEnabled) update.autopilot_last_run_at = null;

  const merged = { ...current, ...update };

  if (merged.imap_enabled) {
    const imap = imapStatus(merged, nextCredentials);
    if (!imap.ok) {
      return NextResponse.json(
        {
          error: "imap_not_configured",
          missing: imap.missing,
          message: `Reply detection needs: ${imap.missing.join("; ")}.`,
        },
        { status: 400 },
      );
    }
  }

  // A different mailbox (or switching it on) starts a fresh UID window.
  const imapTargetChanged = [
    "imap_host",
    "imap_port",
    "imap_security",
    "imap_username",
    "imap_mailbox",
  ].some((key) => (merged[key] ?? null) !== (current[key] ?? null));
  if (imapTargetChanged || (data.imap_enabled === true && !current.imap_enabled)) {
    update.imap_last_uid = null;
    update.imap_uidvalidity = null;
    update.imap_last_error = null;
  }

  if (nextEnabled && !nextPaused) {
    const readiness = await getAutopilotReadiness(supabase, merged, nextCredentials);
    if (!readiness.ready) {
      return NextResponse.json(
        {
          error: "not_ready",
          missing: readiness.missing,
          message: `Autopilot needs: ${readiness.missing.join("; ")}.`,
        },
        { status: 400 },
      );
    }
  }

  const admin = createAdminClient();
  if (Object.keys(credUpdate).length > 0) {
    const { error: credError } = await admin
      .from("business_sending_credentials")
      .upsert({ business_id: data.business_id, ...credUpdate }, { onConflict: "business_id" });
    if (credError) {
      return NextResponse.json(
        { error: `credentials_save_failed: ${credError.message}` },
        { status: 500 },
      );
    }
  }

  const { data: updated, error } = await admin
    .from("businesses")
    .update(update)
    .eq("id", data.business_id)
    .eq("owner_id", user.id)
    .select("id, autopilot_enabled, sending_paused, autopilot_last_run_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (data.autopilot_enabled === false) {
    // Everything Autopilot approved but has not started sending goes back to
    // the human review queue at once.
    const { error: revertError } = await admin
      .from("email_drafts")
      .update({
        status: "pending_approval",
        auto_approved: false,
        approval_required: true,
        approved_by: null,
        approved_at: null,
        scheduled_at: null,
      })
      .eq("business_id", data.business_id)
      .eq("status", "approved")
      .eq("auto_approved", true);
    if (revertError) {
      return NextResponse.json(
        { error: `autopilot_disabled_but_drafts_not_returned: ${revertError.message}` },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({ ok: true, business: updated });
}
