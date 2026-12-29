import nodemailer from "nodemailer";
import { getEnvValue, sendingEnabled } from "@/lib/env";
import { postPublicJson, resolvePublicHost } from "@/lib/scrape/public-fetch";
import { createAdminClient } from "@/lib/supabase/admin";

export type EmailProvider = "resend" | "usesend" | "smtp";
export type SmtpSecurity = "tls" | "starttls" | "none";

export type ProviderBusiness = {
  email_provider?: string | null;
  usesend_base_url?: string | null;
  smtp_host?: string | null;
  smtp_port?: number | null;
  smtp_security?: string | null;
  smtp_username?: string | null;
};

export type SendingCredentials = {
  usesend_api_key?: string | null;
  usesend_webhook_secret?: string | null;
  smtp_password?: string | null;
  imap_password?: string | null;
};

export type ProviderStatus = {
  provider: EmailProvider;
  ok: boolean;
  label: string;
  reason: string | null;
  missing: string[];
};

export type OutboundMessage = {
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  idempotencyKey?: string;
  /** RFC 5322 Message-ID; replies reference it in In-Reply-To / References. */
  messageId?: string;
};

export type SendResult = { providerMessageId: string | null };

export const USESEND_DEFAULT_BASE_URL = "https://app.usesend.com";
const EMAIL_PROVIDERS: EmailProvider[] = ["resend", "usesend", "smtp"];
const SMTP_SECURITY_MODES: SmtpSecurity[] = ["tls", "starttls", "none"];

function nonEmpty(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function nonBlank(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  return value.trim() ? value : null;
}

export function normalizeProvider(value: string | null | undefined): EmailProvider {
  const v = (value ?? "").trim().toLowerCase();
  return (EMAIL_PROVIDERS as string[]).includes(v) ? (v as EmailProvider) : "resend";
}

/**
 * Return a clean origin + optional subpath for a useSend instance, without a
 * trailing slash or `/api` / `/api/v1` suffix. Returns null when invalid.
 */
export function normalizeUseSendBaseUrl(raw: string | null | undefined): string | null {
  const value = nonEmpty(raw);
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    let base = `${url.origin}${url.pathname}`.replace(/\/+$/, "");
    base = base.replace(/\/api(?:\/v1)?$/i, "");
    return base || null;
  } catch {
    return null;
  }
}

/*
 * A business either uses its own mail settings or the server's, never a mix. Mixing them would
 * send the server's password to whatever address someone typed into Settings.
 * `own` marks addresses that came from a user, which must be on the public internet.
 */
type UseSendConfig = { own: boolean; apiKey: string; baseUrl: string | null };

export function resolveUseSendConfig(
  business: ProviderBusiness,
  credentials: SendingCredentials,
): UseSendConfig {
  const ownKey = nonEmpty(credentials.usesend_api_key);
  const ownUrl = nonEmpty(business.usesend_base_url);
  if (ownKey || ownUrl) {
    const baseUrl = normalizeUseSendBaseUrl(ownUrl ?? USESEND_DEFAULT_BASE_URL);
    return {
      own: true,
      apiKey: ownKey ?? "",
      baseUrl: baseUrl?.startsWith("https:") ? baseUrl : null,
    };
  }
  return {
    own: false,
    apiKey: nonEmpty(getEnvValue("USESEND_API_KEY")) ?? "",
    baseUrl: normalizeUseSendBaseUrl(getEnvValue("USESEND_BASE_URL") ?? USESEND_DEFAULT_BASE_URL),
  };
}

type SmtpConfig = {
  own: boolean;
  host: string;
  port: number | null;
  security: SmtpSecurity | null;
  username: string;
  password: string;
};

function parsePort(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isInteger(n) || n < 1 || n > 65535) return null;
  return n;
}

export function resolveSmtpConfig(
  business: ProviderBusiness,
  credentials: SendingCredentials,
): SmtpConfig {
  const own = !!(
    nonEmpty(business.smtp_host) ||
    nonEmpty(business.smtp_username) ||
    nonBlank(credentials.smtp_password)
  );
  const from = own
    ? {
        host: business.smtp_host,
        port: business.smtp_port,
        security: business.smtp_security,
        username: business.smtp_username,
        password: credentials.smtp_password,
      }
    : {
        host: getEnvValue("SMTP_HOST"),
        port: getEnvValue("SMTP_PORT"),
        security: getEnvValue("SMTP_SECURITY"),
        username: getEnvValue("SMTP_USERNAME"),
        password: getEnvValue("SMTP_PASSWORD"),
      };
  const security = nonEmpty(from.security) ?? "starttls";
  return {
    own,
    host: nonEmpty(from.host) ?? "",
    port: from.port === null || from.port === undefined ? 587 : parsePort(from.port),
    security: (SMTP_SECURITY_MODES as string[]).includes(security)
      ? (security as SmtpSecurity)
      : null,
    username: nonEmpty(from.username) ?? "",
    password: nonBlank(from.password) ?? "",
  };
}

export function providerStatus(
  business: ProviderBusiness,
  credentials?: SendingCredentials | null,
): ProviderStatus {
  const provider = normalizeProvider(business.email_provider);
  const creds = credentials ?? {};

  if (provider === "resend") {
    const ok = !!getEnvValue("RESEND_API_KEY");
    return {
      provider,
      ok,
      label: "Resend API key is set on the server",
      reason: ok ? null : "resend_not_configured",
      missing: ok ? [] : ["RESEND_API_KEY is not set on the server"],
    };
  }

  if (provider === "usesend") {
    const cfg = resolveUseSendConfig(business, creds);
    const missing: string[] = [];
    if (!cfg.apiKey) missing.push("useSend API key is not set");
    if (!cfg.baseUrl) missing.push("useSend base URL is not valid");
    const ok = missing.length === 0;
    return {
      provider,
      ok,
      label: "useSend API key and URL are configured",
      reason: ok ? null : "usesend_not_configured",
      missing,
    };
  }

  const smtp = resolveSmtpConfig(business, creds);
  const missing: string[] = [];
  if (!smtp.host) missing.push("SMTP host is not set");
  if (smtp.port === null) missing.push("SMTP port is invalid");
  if (smtp.security === null) missing.push("SMTP security mode is invalid");
  if (smtp.username && !smtp.password) missing.push("SMTP password is not set");
  if (!smtp.username && smtp.password) missing.push("SMTP username is not set");
  const ok = missing.length === 0;
  return {
    provider,
    ok,
    label: "SMTP server settings are configured",
    reason: ok ? null : "smtp_not_configured",
    missing,
  };
}

/** Load provider secrets through the service-role client only. */
export async function loadSendingCredentials(businessId: string): Promise<SendingCredentials> {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("business_sending_credentials")
      .select("usesend_api_key, usesend_webhook_secret, smtp_password, imap_password")
      .eq("business_id", businessId)
      .maybeSingle();
    return (data ?? {}) as SendingCredentials;
  } catch {
    return {};
  }
}

function withMessageIdHeader(message: OutboundMessage): Record<string, string> {
  return message.messageId
    ? { ...message.headers, "Message-ID": message.messageId }
    : message.headers;
}

async function sendViaResend(message: OutboundMessage): Promise<SendResult> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getEnvValue("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
      ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from: `${message.fromName} <${message.fromEmail}>`,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      headers: withMessageIdHeader(message),
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await response.json().catch(() => null)) as { id?: string; message?: string } | null;
  if (!response.ok) throw new Error(`resend_error: ${json?.message ?? response.status}`);
  return { providerMessageId: json?.id ?? null };
}

async function sendViaUseSend(
  business: ProviderBusiness,
  credentials: SendingCredentials,
  message: OutboundMessage,
): Promise<SendResult> {
  const cfg = resolveUseSendConfig(business, credentials);
  if (!cfg.apiKey || !cfg.baseUrl) throw new Error("usesend_not_configured");

  const url = `${cfg.baseUrl}/api/v1/emails`;
  const headers = {
    Authorization: `Bearer ${cfg.apiKey}`,
    ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}),
  };
  const payload = {
    from: `${message.fromName} <${message.fromEmail}>`,
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
    headers: withMessageIdHeader(message),
  };

  let status: number;
  let raw: string;
  if (cfg.own) {
    ({ status, body: raw } = await postPublicJson(url, headers, payload));
  } else {
    const response = await fetch(url, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
    status = response.status;
    raw = await response.text();
  }
  // Only the status: the reply comes from an address a user chose, so don't show its contents.
  if (status < 200 || status >= 300) throw new Error(`usesend_error_${status}`);

  try {
    const emailId = (JSON.parse(raw) as { emailId?: unknown } | null)?.emailId;
    return { providerMessageId: typeof emailId === "string" ? emailId : null };
  } catch {
    return { providerMessageId: null };
  }
}

async function sendViaSmtp(
  business: ProviderBusiness,
  credentials: SendingCredentials,
  message: OutboundMessage,
): Promise<SendResult> {
  const cfg = resolveSmtpConfig(business, credentials);
  if (!cfg.host || cfg.port === null || cfg.security === null) {
    throw new Error("smtp_not_configured");
  }
  if (cfg.username && !cfg.password) throw new Error("smtp_password_missing");
  if (!cfg.username && cfg.password) throw new Error("smtp_username_missing");

  const transport = nodemailer.createTransport({
    host: cfg.own ? await resolvePublicHost(cfg.host) : cfg.host,
    tls: { servername: cfg.host },
    port: cfg.port,
    secure: cfg.security === "tls",
    requireTLS: cfg.security === "starttls",
    ignoreTLS: cfg.security === "none",
    auth: cfg.username ? { user: cfg.username, pass: cfg.password } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });

  try {
    const info = await transport.sendMail({
      from: { name: message.fromName, address: message.fromEmail },
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      headers: message.headers,
      ...(message.messageId ? { messageId: message.messageId } : {}),
    });
    return { providerMessageId: typeof info.messageId === "string" ? info.messageId : null };
  } finally {
    transport.close();
  }
}

export async function sendEmailWithProvider(args: {
  business: ProviderBusiness;
  credentials?: SendingCredentials | null;
  message: OutboundMessage;
}): Promise<SendResult & { provider: EmailProvider }> {
  if (!sendingEnabled()) throw new Error("sending_disabled");
  const { business, message } = args;
  const credentials = args.credentials ?? {};
  const status = providerStatus(business, credentials);
  if (!status.ok) throw new Error(status.reason ?? "email_provider_not_configured");

  if (status.provider === "usesend") {
    return { ...(await sendViaUseSend(business, credentials, message)), provider: status.provider };
  }
  if (status.provider === "smtp") {
    return { ...(await sendViaSmtp(business, credentials, message)), provider: status.provider };
  }
  return { ...(await sendViaResend(message)), provider: status.provider };
}
