import { ImapFlow } from "imapflow";
import { simpleParser, type HeaderValue, type ParsedMail } from "mailparser";
import type { createAdminClient } from "@/lib/supabase/admin";
import { sendingEnabled } from "@/lib/env";
import type { TablesUpdate } from "@/lib/supabase/types";
import { resolvePublicHost } from "@/lib/scrape/public-fetch";
import { extractEmailAddresses, ingestInboundReply } from "./replies";
import type {
  ProviderBusiness,
  SendingCredentials,
  SmtpSecurity,
} from "./providers";

type AdminClient = ReturnType<typeof createAdminClient>;

export type ImapBusiness = ProviderBusiness & {
  id: string;
  sender_email?: string | null;
  imap_enabled?: boolean | null;
  imap_host?: string | null;
  imap_port?: number | null;
  imap_security?: string | null;
  imap_username?: string | null;
  imap_mailbox?: string | null;
  imap_last_uid?: number | string | null;
  imap_uidvalidity?: number | string | null;
};

const IMAP_SECURITY_MODES: SmtpSecurity[] = ["tls", "starttls", "none"];
const HEADERS_TO_KEEP = [
  "auto-submitted",
  "x-autoreply",
  "x-autorespond",
  "precedence",
  "x-auto-response-suppress",
  "message-id",
  "in-reply-to",
  "references",
  "delivered-to",
  "x-original-to",
  "envelope-to",
  "reply-to",
  "from",
  "to",
  "cc",
  "subject",
  "date",
];

function nonEmpty(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function parsePort(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isInteger(n) || n < 1 || n > 65535) return null;
  return n;
}

export type ResolvedImapConfig = {
  host: string;
  port: number | null;
  security: SmtpSecurity | null;
  username: string;
  password: string;
  mailbox: string;
};

/**
 * Only the business's own settings. There is no server-wide fallback mailbox: any account could
 * switch it on and read replies meant for someone else.
 */
export function resolveImapConfig(
  business: ImapBusiness,
  credentials?: SendingCredentials | null,
): ResolvedImapConfig {
  const rawSecurity = nonEmpty(business.imap_security) ?? "tls";
  const security = (IMAP_SECURITY_MODES as string[]).includes(rawSecurity)
    ? (rawSecurity as SmtpSecurity)
    : null;
  return {
    host: nonEmpty(business.imap_host) ?? "",
    port: parsePort(business.imap_port) ?? (security === "tls" ? 993 : security ? 143 : null),
    security,
    username:
      nonEmpty(business.imap_username) ??
      nonEmpty(business.smtp_username) ??
      nonEmpty(business.sender_email) ??
      "",
    password:
      [credentials?.imap_password, credentials?.smtp_password].find((p) => p?.trim()) ?? "",
    mailbox: nonEmpty(business.imap_mailbox) ?? "INBOX",
  };
}

export function imapStatus(
  business: ImapBusiness,
  credentials?: SendingCredentials | null,
): { ok: boolean; missing: string[]; label: string } {
  const cfg = resolveImapConfig(business, credentials);
  const missing: string[] = [];
  if (!cfg.host) missing.push("IMAP host is not set");
  if (cfg.port === null) missing.push("IMAP port is invalid");
  if (cfg.security === null) missing.push("IMAP encryption mode is invalid");
  if (!cfg.username) missing.push("IMAP username is not set");
  if (!cfg.password) missing.push("IMAP password is not set");
  return {
    ok: missing.length === 0,
    missing,
    label: missing.length === 0 ? "IMAP reply mailbox is configured" : missing.join("; "),
  };
}

function headerForInput(value: HeaderValue | undefined): string | string[] | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    const parts = value.map((item) => headerForInput(item as HeaderValue)).filter(
      (item): item is string => typeof item === "string",
    );
    return parts.length ? parts.join(", ") : undefined;
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    const obj = value as unknown as Record<string, unknown>;
    if (typeof obj.text === "string") return obj.text;
  }
  return undefined;
}

function addressesFrom(value: ParsedMail["from"] | ParsedMail["to"] | ParsedMail["cc"]): string[] {
  if (!value) return [];
  const list = Array.isArray(value) ? value : [value];
  const out: string[] = [];
  for (const item of list) {
    for (const entry of item.value ?? []) {
      if (entry.address) out.push(entry.address);
      if (entry.group) {
        for (const member of entry.group) {
          if (member.address) out.push(member.address);
        }
      }
    }
    if (out.length === 0 && item.text) {
      for (const email of extractEmailAddresses(item.text)) out.push(email);
    }
  }
  return Array.from(new Set(out.map((email) => email.toLowerCase())));
}

function toValidDate(value: unknown): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isFinite(date.getTime()) ? date : null;
}

export type ImapPollResult = {
  ok: boolean;
  business_id: string;
  mailbox?: string;
  processed?: number;
  recorded?: number;
  duplicates?: number;
  skipped?: number;
  errors?: number;
  last_uid?: number | null;
  results?: Array<Record<string, unknown>>;
  error?: string;
  reason?: string;
};

const INITIAL_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_MESSAGES_PER_BUSINESS = 25;

async function updateBusinessImapState(
  supabase: AdminClient,
  businessId: string,
  fields: TablesUpdate<"businesses">,
): Promise<void> {
  await supabase.from("businesses").update(fields).eq("id", businessId);
}

/**
 * Check one mailbox for new replies. First run looks back 7 days; later runs
 * read only UIDs newer than the stored high-water mark. Duplicate deliveries
 * are prevented by the reply dedupe key, so re-reading is harmless.
 */
export async function pollImapRepliesForBusiness(
  supabase: AdminClient,
  business: ImapBusiness,
  credentials?: SendingCredentials | null,
  opts: { now?: Date; maxMessages?: number } = {},
): Promise<ImapPollResult> {
  const businessId = String(business.id);
  if (!business.imap_enabled) {
    return { ok: true, business_id: businessId, reason: "imap_disabled", processed: 0 };
  }
  const status = imapStatus(business, credentials);
  if (!status.ok) {
    return {
      ok: false,
      business_id: businessId,
      reason: "imap_not_configured",
      error: status.missing.join("; "),
    };
  }

  const cfg = resolveImapConfig(business, credentials);
  const now = opts.now ?? new Date();
  const maxMessages = opts.maxMessages ?? MAX_MESSAGES_PER_BUSINESS;
  const nowIso = now.toISOString();
  let address: string;
  try {
    address = await resolvePublicHost(cfg.host);
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await updateBusinessImapState(supabase, businessId, {
      imap_last_checked_at: nowIso,
      imap_last_error: error.slice(0, 500),
    });
    return { ok: false, business_id: businessId, mailbox: cfg.mailbox, error };
  }
  const client = new ImapFlow({
    host: address,
    servername: cfg.host,
    port: cfg.port ?? 993,
    secure: cfg.security === "tls",
    doSTARTTLS: cfg.security === "starttls" ? true : cfg.security === "none" ? false : undefined,
    auth: { user: cfg.username, pass: cfg.password },
    logger: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  let lock: { release(): void } | null = null;
  try {
    await client.connect();
    lock = await client.getMailboxLock(cfg.mailbox);
    const mailbox = client.mailbox;
    if (!mailbox) throw new Error("mailbox_unavailable");
    const uidValidity = String(mailbox.uidValidity);
    const storedValidity = business.imap_uidvalidity ? String(business.imap_uidvalidity) : null;
    const storedUid = Math.max(0, Number(business.imap_last_uid ?? 0) || 0);
    const lastUid = storedValidity && storedValidity === uidValidity ? storedUid : 0;

    let uids: number[] = [];
    if (lastUid > 0) {
      const found = await client.search({ uid: `${lastUid + 1}:*` }, { uid: true });
      uids = (Array.isArray(found) ? found : [])
        .filter((uid) => uid > lastUid)
        .sort((a, b) => a - b)
        .slice(0, maxMessages);
    } else {
      const found = await client.search(
        { since: new Date(now.getTime() - INITIAL_LOOKBACK_MS) },
        { uid: true },
      );
      uids = (Array.isArray(found) ? found : [])
        .sort((a, b) => a - b)
        .slice(-maxMessages);
    }

    let highestUid = lastUid;
    let processed = 0;
    let recorded = 0;
    let duplicates = 0;
    let skipped = 0;
    let errors = 0;
    const results: Array<Record<string, unknown>> = [];

    for (const uid of uids) {
      processed += 1;
      highestUid = Math.max(highestUid, uid);
      try {
        const message = await client.fetchOne(
          String(uid),
          { uid: true, source: true, internalDate: true },
          { uid: true },
        );
        if (!message || !message.source) {
          errors += 1;
          results.push({ uid, error: "message_unavailable" });
          continue;
        }
        const parsed = await simpleParser(message.source);
        const headers: Record<string, string | string[]> = {};
        for (const key of HEADERS_TO_KEEP) {
          const value = headerForInput(parsed.headers.get(key));
          if (value !== undefined) headers[key] = value;
        }
        const receivedAt =
          toValidDate(message.internalDate) ?? toValidDate(parsed.date) ?? now;
        const ingestResult = await ingestInboundReply(supabase, {
          businessId,
          provider: "imap",
          mailbox: cfg.mailbox,
          from: addressesFrom(parsed.from),
          to: addressesFrom(parsed.to),
          cc: addressesFrom(parsed.cc),
          subject: parsed.subject ?? "",
          text: parsed.text ?? "",
          html: typeof parsed.html === "string" ? parsed.html : "",
          messageId: parsed.messageId ?? null,
          inReplyTo: parsed.inReplyTo ?? null,
          references: parsed.references ?? null,
          headers,
          receivedAt,
        });
        if (ingestResult.status === "recorded") {
          recorded += 1;
          results.push({
            uid,
            status: "recorded",
            category: ingestResult.category,
            lead_id: ingestResult.lead_id,
            cancelled_drafts: ingestResult.cancelled_drafts,
          });
        } else if (ingestResult.status === "duplicate") {
          duplicates += 1;
          results.push({ uid, status: "duplicate" });
        } else {
          skipped += 1;
          results.push({ uid, status: "skipped", reason: ingestResult.reason });
        }
      } catch (err) {
        errors += 1;
        results.push({ uid, error: err instanceof Error ? err.message : String(err) });
      }
    }

    const lastUidToStore = highestUid > 0 ? highestUid : null;
    await updateBusinessImapState(supabase, businessId, {
      imap_last_uid: lastUidToStore,
      imap_uidvalidity: Number(uidValidity),
      imap_last_checked_at: nowIso,
      imap_last_error: null,
    });

    return {
      ok: true,
      business_id: businessId,
      mailbox: cfg.mailbox,
      processed,
      recorded,
      duplicates,
      skipped,
      errors,
      last_uid: lastUidToStore,
      results,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await updateBusinessImapState(supabase, businessId, {
      imap_last_checked_at: nowIso,
      imap_last_error: message.slice(0, 500),
    }).catch(() => undefined);
    return {
      ok: false,
      business_id: businessId,
      mailbox: cfg.mailbox,
      error: message,
    };
  } finally {
    try {
      lock?.release();
    } catch {
      // Ignore lock release errors while closing.
    }
    try {
      await client.logout();
    } catch {
      try {
        client.close();
      } catch {
        // Connection already closed.
      }
    }
  }
}

export type ImapTickResult = {
  checked: number;
  recorded: number;
  duplicates: number;
  skipped: number;
  errors: number;
  results: ImapPollResult[];
};

/**
 * Poll every business that has IMAP reply detection enabled. A hard time budget
 * keeps one slow mailbox from blocking the cron tick.
 */
export async function pollImapReplies(
  supabase: AdminClient,
  opts: { now?: Date; maxBusinesses?: number; timeBudgetMs?: number } = {},
): Promise<ImapTickResult> {
  if (!sendingEnabled()) {
    return { checked: 0, recorded: 0, duplicates: 0, skipped: 0, errors: 0, results: [] };
  }
  const now = opts.now ?? new Date();
  const startedAt = Date.now();
  const timeBudgetMs = opts.timeBudgetMs ?? 40_000;
  const maxBusinesses = opts.maxBusinesses ?? 25;

  const { data: businessRows } = await supabase
    .from("businesses")
    .select(
      "id, sender_email, smtp_username, imap_enabled, imap_host, imap_port, imap_security, imap_username, imap_mailbox, imap_last_uid, imap_uidvalidity",
    )
    .eq("imap_enabled", true)
    .order("created_at", { ascending: true })
    .limit(maxBusinesses);
  const businesses = (businessRows ?? []) as ImapBusiness[];
  if (businesses.length === 0) {
    return { checked: 0, recorded: 0, duplicates: 0, skipped: 0, errors: 0, results: [] };
  }

  const businessIds = businesses.map((business) => String(business.id));
  const { data: credentialRows } = await supabase
    .from("business_sending_credentials")
    .select("business_id, imap_password, smtp_password")
    .in("business_id", businessIds);
  const credentialsByBusiness = new Map<string, SendingCredentials>(
    ((credentialRows ?? []) as Array<Record<string, unknown>>).map((row) => [
      String(row.business_id),
      row as SendingCredentials,
    ]),
  );

  const results: ImapPollResult[] = [];
  const totals: ImapTickResult = {
    checked: 0,
    recorded: 0,
    duplicates: 0,
    skipped: 0,
    errors: 0,
    results,
  };

  for (const business of businesses) {
    if (Date.now() - startedAt > timeBudgetMs) break;
    const result = await pollImapRepliesForBusiness(
      supabase,
      business,
      credentialsByBusiness.get(String(business.id)),
      { now },
    );
    results.push(result);
    totals.checked += 1;
    totals.recorded += result.recorded ?? 0;
    totals.duplicates += result.duplicates ?? 0;
    totals.skipped += result.skipped ?? 0;
    totals.errors += result.errors ?? 0;
    if (!result.ok) totals.errors += 1;
  }
  return totals;
}
