"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Loader2,
  PauseCircle,
  PlayCircle,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils/cn";
import { formatUtc } from "@/lib/ui/present";

type Readiness = {
  ready: boolean;
  checks: Array<{ id: string; ok: boolean; label: string }>;
  missing: string[];
};

type EmailProvider = "resend" | "usesend" | "smtp";
type SmtpSecurity = "starttls" | "tls" | "none";

type Business = {
  id: string;
  autopilot_enabled: boolean | null;
  sending_paused: boolean | null;
  autopilot_daily_email_limit: number | null;
  autopilot_min_fit_score: number | null;
  mailing_address: string | null;
  sender_name: string | null;
  sender_email: string | null;
  allowed_link_domains: string[] | null;
  email_provider: string | null;
  usesend_base_url: string | null;
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_security: string | null;
  smtp_username: string | null;
  has_usesend_api_key: boolean;
  has_usesend_webhook_secret: boolean;
  has_smtp_password: boolean;
  has_imap_password: boolean;
  imap_enabled: boolean | null;
  imap_host: string | null;
  imap_port: number | null;
  imap_security: string | null;
  imap_username: string | null;
  imap_mailbox: string | null;
  imap_last_checked_at: string | null;
  imap_last_error: string | null;
};

function normalizeProvider(value: string | null): EmailProvider {
  return value === "usesend" || value === "smtp" ? value : "resend";
}

function normalizeSmtpSecurity(value: string | null): SmtpSecurity {
  return value === "tls" || value === "none" ? value : "starttls";
}

function normalizeImapSecurity(value: string | null): SmtpSecurity {
  return value === "starttls" || value === "none" ? value : "tls";
}

export function AutopilotSettingsForm({
  business,
  readiness,
}: {
  business: Business;
  readiness: Readiness;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(!!business.autopilot_enabled);
  const [paused, setPaused] = useState(!!business.sending_paused);
  const [provider, setProvider] = useState<EmailProvider>(normalizeProvider(business.email_provider));
  const [imapEnabled, setImapEnabled] = useState(!!business.imap_enabled);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(payload: Record<string, unknown>) {
    const res = await fetch("/api/autopilot", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ business_id: business.id, ...payload }),
    });
    const json = await res.json().catch(() => ({}));
    return { res, json };
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setSaved(false);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const domains = String(fd.get("allowed_link_domains") ?? "")
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const payload: Record<string, unknown> = {
      autopilot_enabled: enabled,
      sending_paused: enabled ? paused : false,
      autopilot_daily_email_limit: Number(fd.get("autopilot_daily_email_limit") ?? 20),
      autopilot_min_fit_score: Number(fd.get("autopilot_min_fit_score") ?? 70),
      mailing_address: String(fd.get("mailing_address") ?? "").trim() || null,
      sender_name: String(fd.get("sender_name") ?? "").trim() || null,
      sender_email: String(fd.get("sender_email") ?? "").trim() || null,
      allowed_link_domains: domains,
      email_provider: provider,
      imap_enabled: imapEnabled,
    };

    if (provider === "usesend") {
      payload.usesend_base_url = String(fd.get("usesend_base_url") ?? "").trim() || null;
      const apiKey = String(fd.get("usesend_api_key") ?? "").trim();
      if (apiKey) payload.usesend_api_key = apiKey;
      const webhookSecret = String(fd.get("usesend_webhook_secret") ?? "").trim();
      if (webhookSecret) payload.usesend_webhook_secret = webhookSecret;
    } else if (provider === "smtp") {
      payload.smtp_host = String(fd.get("smtp_host") ?? "").trim() || null;
      payload.smtp_port = Number(fd.get("smtp_port") ?? 587);
      payload.smtp_security = String(fd.get("smtp_security") ?? "starttls");
      payload.smtp_username = String(fd.get("smtp_username") ?? "").trim() || null;
      const password = String(fd.get("smtp_password") ?? "");
      if (password.trim()) payload.smtp_password = password;
    }

    if (imapEnabled) {
      payload.imap_host = String(fd.get("imap_host") ?? "").trim() || null;
      payload.imap_port = Number(fd.get("imap_port") ?? 993);
      payload.imap_security = String(fd.get("imap_security") ?? "tls");
      payload.imap_username = String(fd.get("imap_username") ?? "").trim() || null;
      payload.imap_mailbox = String(fd.get("imap_mailbox") ?? "").trim() || null;
      const imapPassword = String(fd.get("imap_password") ?? "");
      if (imapPassword.trim()) payload.imap_password = imapPassword;
    }

    const { res, json } = await post(payload);
    setLoading(false);
    if (!res.ok) {
      if (json.error === "not_ready") {
        setEnabled(false);
        setPaused(false);
      }
      setError(json.message ?? json.error ?? "Save failed");
      router.refresh();
      return;
    }
    setPaused(!!payload.sending_paused);
    setSaved(true);
    router.refresh();
  }

  async function togglePause() {
    setLoading(true);
    setSaved(false);
    setError(null);
    const nextPaused = !paused;
    const { res, json } = await post({ sending_paused: nextPaused });
    setLoading(false);
    if (!res.ok) {
      setError(json.message ?? json.error ?? "Could not update the pause state");
      return;
    }
    setPaused(nextPaused);
    router.refresh();
  }

  const active = enabled && !paused;
  const readyCount = readiness.checks.filter((check) => check.ok).length;

  return (
    <form onSubmit={onSubmit} onChange={() => setSaved(false)} className="space-y-6">
      <div
        className={cn(
          "flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between",
          active
            ? "border-success/20 bg-success/[0.06]"
            : enabled && paused
              ? "border-warning/20 bg-warning/[0.06]"
              : "border-border/80 bg-secondary/40",
        )}
      >
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
              active
                ? "bg-success text-white"
                : enabled && paused
                  ? "bg-warning text-white"
                  : "bg-white text-muted-foreground shadow-sm",
            )}
          >
            {active ? <Sparkles className="h-[18px] w-[18px]" /> : paused ? <PauseCircle className="h-[18px] w-[18px]" /> : <ShieldCheck className="h-[18px] w-[18px]" />}
          </span>
          <div>
            <p
              className={cn(
                "text-sm font-semibold",
                active ? "text-success" : enabled && paused ? "text-warning" : "text-foreground",
              )}
            >
              {active ? "Autopilot is on" : enabled && paused ? "Autopilot is paused" : "Manual approval mode"}
            </p>
            <p className="mt-1 max-w-xl text-[13px] leading-6 text-muted-foreground">
              {active
                ? "F09 Reach starts a prospecting run within 5 minutes, then once a day, and sends compliant drafts automatically inside the daily limit."
                : enabled && paused
                  ? "No new prospecting runs start and queued emails wait. Resume when you are ready."
                  : "Every draft waits for your approval before it can be sent."}
            </p>
          </div>
        </div>
        {enabled && (
          <Button
            type="button"
            variant={paused ? "default" : "outline"}
            size="sm"
            onClick={togglePause}
            disabled={loading}
            className={cn("w-fit shrink-0", !paused && "border-warning/30 text-warning hover:border-warning/40 hover:bg-warning/10 hover:text-warning")}
          >
            {paused ? <PlayCircle className="mr-2 h-4 w-4" /> : <PauseCircle className="mr-2 h-4 w-4" />}
            {paused ? "Resume everything" : "Pause everything"}
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <label className="flex cursor-pointer items-start gap-3.5 rounded-2xl border border-border/80 bg-white p-4 transition-colors hover:border-primary/25">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              const checked = e.target.checked;
              setEnabled(checked);
              if (!checked) setPaused(false);
              setSaved(false);
            }}
            className="checkbox-field mt-0.5"
          />
          <span>
            <span className="block text-sm font-semibold text-foreground">Run on Autopilot</span>
            <span className="mt-1 block text-[13px] leading-6 text-muted-foreground">
              Find companies, write personal emails, and send them automatically. Drafts that fail a
              safety check wait for your review. When off, you approve every draft.
            </span>
          </span>
        </label>

        <div className="rounded-2xl border border-border/80 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-foreground">Autopilot readiness</span>
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-semibold",
                readiness.ready ? "bg-success/10 text-success" : "bg-warning/10 text-warning",
              )}
            >
              {readyCount} of {readiness.checks.length} ready
            </span>
          </div>
          <ul className="mt-3 space-y-1.5">
            {readiness.checks.map((check) => (
              <li
                key={check.id}
                className={cn(
                  "flex items-start gap-2 rounded-xl px-2.5 py-2 text-[13px] leading-5",
                  check.ok ? "bg-success/[0.06] text-success" : "bg-warning/[0.06] text-warning",
                )}
              >
                {check.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>{check.label}</span>
              </li>
            ))}
          </ul>
          {!readiness.ready && (
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              You can save these settings now. Autopilot can be turned on after every item is ready.
            </p>
          )}
        </div>
      </div>

      <FormSection
        icon={UserRound}
        title="Sender identity"
        description="What prospects see when your email arrives."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field htmlFor="sender_name" label="Sender name">
            <Input
              id="sender_name"
              name="sender_name"
              defaultValue={business.sender_name ?? ""}
              placeholder="e.g. Alex from F09 Reach"
            />
          </Field>
          <Field
            htmlFor="sender_email"
            label="Sender email"
            hint={
              provider === "resend"
                ? "Leave blank to use the server sender. Use an address on a domain verified in Resend."
                : provider === "usesend"
                  ? "Leave blank to use the server sender. Use an address on a domain verified in useSend."
                  : "Use the mailbox address, or a sender your SMTP server allows."
            }
          >
            <Input
              id="sender_email"
              name="sender_email"
              type="email"
              defaultValue={business.sender_email ?? ""}
              placeholder="hello@yourdomain.com"
            />
          </Field>
        </div>
        <Field
          htmlFor="mailing_address"
          label="Business mailing address *"
          hint="Added to the footer of every email. Anti-spam law requires a physical address, so no email can be sent without it."
        >
          <Textarea
            id="mailing_address"
            name="mailing_address"
            rows={2}
            required
            defaultValue={business.mailing_address ?? ""}
            placeholder="123 Main St, Suite 4, Austin, TX 78701"
          />
        </Field>
      </FormSection>

      <FormSection
        icon={Send}
        title="Sending provider"
        description="Pick how email leaves your workspace."
      >
        <Field htmlFor="email_provider" label="Email provider">
          <select
            id="email_provider"
            name="email_provider"
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value as EmailProvider);
              setSaved(false);
            }}
            className="select-field"
          >
            <option value="resend">Resend</option>
            <option value="usesend">useSend (cloud or self-hosted)</option>
            <option value="smtp">SMTP mailbox (Gmail, Microsoft 365, other)</option>
          </select>
        </Field>

        {provider === "resend" && (
          <p className="rounded-xl bg-secondary/60 px-3.5 py-3 text-[13px] leading-6 text-muted-foreground">
            Uses RESEND_API_KEY set on the server. Verify your sender domain in Resend and add a
            webhook for /api/webhooks/resend.
          </p>
        )}

        {provider === "usesend" && (
          <div className="space-y-4 rounded-2xl border border-border/70 bg-surface p-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-warning/20 bg-warning/[0.07] p-3 text-xs leading-5 text-warning">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                useSend sends through Amazon SES, on its cloud and when self-hosted. AWS rules ban
                unsolicited email. Use useSend for opt-in or transactional mail, not cold outreach.
              </span>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field htmlFor="usesend_api_key" label="useSend API key">
                <Input
                  id="usesend_api_key"
                  name="usesend_api_key"
                  type="password"
                  autoComplete="off"
                  placeholder={business.has_usesend_api_key ? "Saved. Leave blank to keep it." : "us_..."}
                />
              </Field>
              <Field htmlFor="usesend_base_url" label="useSend URL">
                <Input
                  id="usesend_base_url"
                  name="usesend_base_url"
                  type="url"
                  defaultValue={business.usesend_base_url ?? ""}
                  placeholder="https://app.usesend.com"
                />
              </Field>
            </div>
            <Field
              htmlFor="usesend_webhook_secret"
              label="Webhook signing secret"
              hint="Optional, but needed to record bounces and complaints. Leave the URL blank for useSend Cloud. For a self-hosted server, enter its URL."
            >
              <Input
                id="usesend_webhook_secret"
                name="usesend_webhook_secret"
                type="password"
                autoComplete="off"
                placeholder={
                  business.has_usesend_webhook_secret ? "Saved. Leave blank to keep it." : "whsec_..."
                }
              />
            </Field>
          </div>
        )}

        {provider === "smtp" && (
          <div className="space-y-4 rounded-2xl border border-border/70 bg-surface p-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Field htmlFor="smtp_host" label="SMTP host">
                <Input
                  id="smtp_host"
                  name="smtp_host"
                  defaultValue={business.smtp_host ?? ""}
                  placeholder="smtp.gmail.com"
                />
              </Field>
              <Field htmlFor="smtp_port" label="SMTP port">
                <Input
                  id="smtp_port"
                  name="smtp_port"
                  type="number"
                  min={1}
                  max={65535}
                  required
                  defaultValue={String(business.smtp_port ?? 587)}
                />
              </Field>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field htmlFor="smtp_security" label="Encryption">
                <select
                  id="smtp_security"
                  name="smtp_security"
                  defaultValue={normalizeSmtpSecurity(business.smtp_security)}
                  className="select-field"
                >
                  <option value="starttls">STARTTLS (port 587)</option>
                  <option value="tls">TLS (port 465)</option>
                  <option value="none">None (local relay only)</option>
                </select>
              </Field>
              <Field htmlFor="smtp_username" label="SMTP username">
                <Input
                  id="smtp_username"
                  name="smtp_username"
                  autoComplete="username"
                  defaultValue={business.smtp_username ?? ""}
                  placeholder="you@yourdomain.com"
                />
              </Field>
            </div>
            <Field
              htmlFor="smtp_password"
              label="SMTP password"
              hint="Gmail and Microsoft 365 need an app password. SMTP does not send delivery, bounce, or complaint events back to F09 Reach; review your mailbox for bounces."
            >
              <Input
                id="smtp_password"
                name="smtp_password"
                type="password"
                autoComplete="new-password"
                placeholder={
                  business.has_smtp_password
                    ? "Saved. Leave blank to keep it."
                    : "App password or SMTP password"
                }
              />
            </Field>
          </div>
        )}
      </FormSection>

      <FormSection
        icon={Inbox}
        title="Reply detection"
        description="Every reply stops all unsent drafts for that lead and is sorted as interested, not interested, or out of office."
      >
        <label className="flex cursor-pointer items-start gap-3.5 rounded-2xl border border-border/80 bg-surface p-4 transition-colors hover:border-primary/25">
          <input
            type="checkbox"
            checked={imapEnabled}
            onChange={(e) => {
              setImapEnabled(e.target.checked);
              setSaved(false);
            }}
            className="checkbox-field mt-0.5"
          />
          <span>
            <span className="block text-sm font-semibold text-foreground">Poll a mailbox with IMAP</span>
            <span className="mt-1 block text-[13px] leading-6 text-muted-foreground">
              Resend inbound and the signed reply webhook work without this mailbox check. Turn
              this on for SMTP mailboxes (recommended), or any mailbox you want F09 Reach to read.
            </span>
          </span>
        </label>

        {imapEnabled && (
          <div className="space-y-4 rounded-2xl border border-border/70 bg-surface p-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Field htmlFor="imap_host" label="IMAP host">
                <Input
                  id="imap_host"
                  name="imap_host"
                  defaultValue={business.imap_host ?? ""}
                  placeholder="imap.gmail.com"
                  required
                />
              </Field>
              <Field htmlFor="imap_port" label="IMAP port">
                <Input
                  id="imap_port"
                  name="imap_port"
                  type="number"
                  min={1}
                  max={65535}
                  required
                  defaultValue={String(business.imap_port ?? 993)}
                />
              </Field>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field htmlFor="imap_security" label="IMAP encryption">
                <select
                  id="imap_security"
                  name="imap_security"
                  defaultValue={normalizeImapSecurity(business.imap_security)}
                  className="select-field"
                >
                  <option value="tls">TLS (port 993)</option>
                  <option value="starttls">STARTTLS (port 143)</option>
                  <option value="none">None (local relay only)</option>
                </select>
              </Field>
              <Field htmlFor="imap_username" label="IMAP username">
                <Input
                  id="imap_username"
                  name="imap_username"
                  autoComplete="username"
                  defaultValue={business.imap_username ?? ""}
                  placeholder="you@yourdomain.com"
                />
              </Field>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field htmlFor="imap_mailbox" label="Mailbox folder">
                <Input
                  id="imap_mailbox"
                  name="imap_mailbox"
                  defaultValue={business.imap_mailbox ?? ""}
                  placeholder="INBOX"
                />
              </Field>
              <Field htmlFor="imap_password" label="IMAP password">
                <Input
                  id="imap_password"
                  name="imap_password"
                  type="password"
                  autoComplete="new-password"
                  placeholder={
                    business.has_imap_password
                      ? "Saved. Leave blank to keep it."
                      : business.has_smtp_password
                        ? "Blank uses the saved SMTP password"
                        : "App password or IMAP password"
                  }
                />
              </Field>
            </div>
            <p className="text-[13px] leading-6 text-muted-foreground">
              Gmail and Microsoft 365 need an app password. Leave the username or password blank to
              fall back to the SMTP login, or set IMAP_HOST, IMAP_PORT, IMAP_SECURITY,
              IMAP_USERNAME, and IMAP_PASSWORD on the server. A saved IMAP password overrides those
              variables.
            </p>
            {(business.imap_last_checked_at || business.imap_last_error) && (
              <div className="space-y-1 rounded-xl border border-border/70 bg-white px-3.5 py-3 text-xs leading-5 text-muted-foreground">
                {business.imap_last_checked_at && (
                  <span className="block">Last checked: {formatUtc(business.imap_last_checked_at)}.</span>
                )}
                {business.imap_last_error && (
                  <span className="block break-words text-destructive">Last error: {business.imap_last_error}</span>
                )}
              </div>
            )}
          </div>
        )}
      </FormSection>

      <FormSection
        icon={ShieldCheck}
        title="Limits & safety"
        description="Keep volume calm and links under control."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            htmlFor="autopilot_daily_email_limit"
            label="Daily email limit"
            hint="Maximum emails sent to this business's leads in any 24 hours. Start low on a new mailbox."
          >
            <Input
              id="autopilot_daily_email_limit"
              name="autopilot_daily_email_limit"
              type="number"
              min={1}
              max={200}
              required
              defaultValue={String(business.autopilot_daily_email_limit ?? 20)}
            />
          </Field>
          <Field
            htmlFor="autopilot_min_fit_score"
            label="Minimum fit score"
            hint="Autopilot only sends to leads scored at or above this value (0–100)."
          >
            <Input
              id="autopilot_min_fit_score"
              name="autopilot_min_fit_score"
              type="number"
              min={0}
              max={100}
              required
              defaultValue={String(business.autopilot_min_fit_score ?? 70)}
            />
          </Field>
        </div>
        <Field
          htmlFor="allowed_link_domains"
          label="Allowed link domains"
          hint="One domain per line. Links to these domains, your website, your sender domain, and the recipient's domain pass the safety check. Other links are held for review."
        >
          <Textarea
            id="allowed_link_domains"
            name="allowed_link_domains"
            rows={2}
            defaultValue={(business.allowed_link_domains ?? []).join("\n")}
            placeholder="calendly.com"
          />
        </Field>
      </FormSection>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-destructive/[0.07] px-3.5 py-3 text-sm leading-5 text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="break-words">{error}</span>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-border/70 pt-5">
        <Button type="submit" disabled={loading}>
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="mr-2 h-4 w-4" aria-hidden="true" />}
          {loading ? "Saving…" : "Save sending settings"}
        </Button>
        <span role="status" aria-live="polite" className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
          {saved && (
            <>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Saved.
            </>
          )}
        </span>
      </div>
    </form>
  );
}

function FormSection({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border/80 bg-white p-4 sm:p-5">
      <div className="flex items-start gap-3 border-b border-border/60 pb-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
          <Icon className="h-4 w-4" />
        </span>
        <div>
          <h3 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">{title}</h3>
          <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function Field({
  htmlFor,
  label,
  hint,
  children,
}: {
  htmlFor: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}
    </div>
  );
}
