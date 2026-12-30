import { createHash } from "node:crypto";
import type { createAdminClient } from "@/lib/supabase/admin";
import { getEnvValue } from "@/lib/env";
import {
  classifyReply,
  cleanReplyText,
  htmlToPlainText,
  isReplyCategory,
  replySnippet,
  type ReplyCategory,
  type ReplyCategorySource,
} from "./reply-classifier";

type AdminClient = ReturnType<typeof createAdminClient>;

export type InboundReplyInput = {
  businessId?: string | null;
  leadId?: string | null;
  provider: string;
  from?: unknown;
  to?: unknown;
  cc?: unknown;
  subject?: string | null;
  text?: string | null;
  html?: string | null;
  messageId?: string | null;
  inReplyTo?: unknown;
  references?: unknown;
  headers?: unknown;
  autoSubmitted?: boolean | string | null;
  receivedAt?: string | Date | null;
  mailbox?: string | null;
};

export type ReplyIngestResult =
  | {
      status: "recorded";
      reply_id: string;
      lead_id: string;
      business_id: string;
      category: ReplyCategory;
      category_source: ReplyCategorySource;
      needs_review: boolean;
      opt_out: boolean;
      cancelled_drafts: number;
    }
  | {
      status: "duplicate";
      reply_id: string | null;
      lead_id: string;
      business_id: string;
    }
  | { status: "skipped"; reason: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_ADDRESS_RE = /[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const UUID_OR_ANY_KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

function collectStrings(value: unknown, depth = 0): string[] {
  if (value === null || value === undefined) return [];
  if (typeof value === "string") return [value];
  if (typeof value === "number" || typeof value === "boolean") return [String(value)];
  if (depth > 5) return [];
  if (Array.isArray(value)) return value.flatMap((item) => collectStrings(item, depth + 1));
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>).flatMap((item) =>
      collectStrings(item, depth + 1),
    );
  }
  return [];
}

/** Pull every email address out of strings, address objects, or arrays. */
export function extractEmailAddresses(value: unknown): string[] {
  const out = new Set<string>();
  for (const text of collectStrings(value)) {
    const matches = text.match(EMAIL_ADDRESS_RE) ?? [];
    for (const match of matches) {
      const email = match.toLowerCase().replace(/^\.+|\.+$/g, "");
      if (email.length >= 3 && email.length <= 320) out.add(email);
    }
  }
  return Array.from(out);
}

/** Normalize a Message-ID to the canonical angle-bracket form. */
export function normalizeMessageId(value: unknown): string | null {
  const joined = collectStrings(value).join(" ").trim();
  if (!joined) return null;
  const angle = joined.match(/<[^<>\s]+>/);
  if (angle) return angle[0].trim();
  const token = joined
    .split(/[\s,;]+/)
    .map((part) => part.replace(/^[<"']+|[>"',;)]+$/g, ""))
    .find((part) => part.includes("@"));
  if (!token) return null;
  return `<${token}>`;
}

/** Extract all Message-IDs from References / In-Reply-To values. */
export function extractMessageIds(value: unknown): string[] {
  const joined = collectStrings(value).join(" ");
  if (!joined.trim()) return [];
  const ids = new Set<string>();
  const angle = joined.match(/<[^<>\s]+>/g) ?? [];
  for (const item of angle) ids.add(item.trim());
  if (ids.size === 0) {
    for (const token of joined.split(/[\s,;]+/)) {
      const normalized = normalizeMessageId(token);
      if (normalized) ids.add(normalized);
    }
  }
  return Array.from(ids);
}

function headerValueToString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    const parts = value.map((item) => headerValueToString(item)).filter((item): item is string => !!item);
    return parts.length ? parts.join(", ") : null;
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.text === "string") return obj.text;
    if (typeof obj.value === "string") return obj.value;
  }
  return null;
}

/**
 * Normalize headers from an object, [{name, value}], a newline-delimited header
 * string (SendGrid), or a JSON string into a lowercase-key record.
 */
export function normalizeHeaders(value: unknown): Record<string, string | string[]> | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        return normalizeHeaders(JSON.parse(trimmed));
      } catch {
        // Fall through to line parsing.
      }
    }
    const out: Record<string, string | string[]> = {};
    for (const line of trimmed.split(/\r?\n/)) {
      const colon = line.indexOf(":");
      if (colon <= 0) continue;
      const key = line.slice(0, colon).trim().toLowerCase();
      const val = line.slice(colon + 1).trim();
      if (!key) continue;
      const existing = out[key];
      if (existing === undefined) out[key] = val;
      else if (Array.isArray(existing)) existing.push(val);
      else out[key] = [existing, val];
    }
    return Object.keys(out).length ? out : null;
  }
  if (Array.isArray(value)) {
    const out: Record<string, string | string[]> = {};
    for (const item of value) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const rawKey = obj.name ?? obj.Name ?? obj.key ?? obj.Key;
      const rawVal = obj.value ?? obj.Value;
      if (typeof rawKey !== "string") continue;
      const key = rawKey.trim().toLowerCase();
      const val = headerValueToString(rawVal);
      if (!key || val === null) continue;
      const existing = out[key];
      if (existing === undefined) out[key] = val;
      else if (Array.isArray(existing)) existing.push(val);
      else out[key] = [existing, val];
    }
    return Object.keys(out).length ? out : null;
  }
  if (typeof value === "object") {
    const out: Record<string, string | string[]> = {};
    for (const [rawKey, rawVal] of Object.entries(value as Record<string, unknown>)) {
      const key = rawKey.trim().toLowerCase();
      if (!key) continue;
      const val = headerValueToString(rawVal);
      if (val !== null) out[key] = val;
    }
    return Object.keys(out).length ? out : null;
  }
  return null;
}

export function readHeader(headers: unknown, name: string): string | null {
  const record = normalizeHeaders(headers);
  if (!record) return null;
  const value = record[name.toLowerCase()];
  if (Array.isArray(value)) return value.join(", ");
  return value ?? null;
}

function headerLooksAutoSubmitted(headers: Record<string, string | string[]> | null): boolean {
  if (!headers) return false;
  const get = (name: string) => {
    const value = headers[name];
    return Array.isArray(value) ? value.join(", ") : value ?? "";
  };
  const autoSubmitted = get("auto-submitted").trim();
  if (autoSubmitted && !/^no\b/i.test(autoSubmitted)) return true;
  if (/^(?:yes|true|auto)/i.test(get("x-autoreply").trim())) return true;
  if (/^(?:yes|true|auto)/i.test(get("x-autorespond").trim())) return true;
  if (/auto[-_ ]?reply/i.test(get("precedence"))) return true;
  if (/\boof\b/i.test(get("x-auto-response-suppress"))) return true;
  return false;
}

/** Build a stable dedupe key from Message-ID (preferred) or content. */
export function buildReplyDedupeKey(args: {
  messageId?: string | null;
  fromEmail: string;
  subject: string;
  receivedAtIso: string;
  bodyText: string;
}): string {
  const messageId = normalizeMessageId(args.messageId);
  if (messageId) return messageId;
  return createHash("sha256")
    .update(
      `${args.fromEmail}|${args.subject.trim().toLowerCase()}|${args.receivedAtIso}|${args.bodyText
        .slice(0, 500)
        .trim()
        .toLowerCase()}`,
    )
    .digest("hex");
}

function pickString(body: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === "string" && value.trim()) return value;
    if (Array.isArray(value)) {
      const first = value.find((item) => typeof item === "string" && item.trim());
      if (typeof first === "string") return first;
    }
  }
  return null;
}

function parseJsonObject(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

/**
 * Normalize common inbound reply webhook shapes (generic, Postmark, SendGrid
 * Inbound Parse) into one input object.
 */
export function parseReplyWebhookPayload(body: Record<string, unknown>): InboundReplyInput {
  const headers = normalizeHeaders(body.headers ?? body.Headers ?? body.header);
  const envelope = parseJsonObject(body.envelope);
  const from =
    body.from ??
    body.From ??
    body.from_email ??
    body.sender ??
    envelope?.from ??
    envelope?.From ??
    (headers ? readHeader(headers, "from") : null);
  const to =
    body.to ??
    body.To ??
    body.to_email ??
    body.recipient ??
    body.recipients ??
    body.envelope_to ??
    envelope?.to ??
    envelope?.To ??
    (headers ? readHeader(headers, "to") : null);
  const cc = body.cc ?? body.Cc ?? (headers ? readHeader(headers, "cc") : null);
  const subject =
    pickString(body, ["subject", "Subject"]) ??
    (headers ? readHeader(headers, "subject") : null) ??
    "";
  const text =
    pickString(body, ["text", "TextBody", "plain", "stripped-text", "body", "body_text", "Text"]) ??
    "";
  const html =
    pickString(body, ["html", "HtmlBody", "body_html", "body-html", "Html"]) ?? "";
  const messageId =
    pickString(body, ["message_id", "messageId", "MessageID", "Message-Id"]) ??
    (headers ? readHeader(headers, "message-id") : null);
  const inReplyTo =
    body.in_reply_to ??
    body.inReplyTo ??
    body.InReplyTo ??
    body.InReplyTo ??
    (headers ? readHeader(headers, "in-reply-to") : null) ??
    null;
  const references =
    body.references ??
    body.References ??
    (headers ? readHeader(headers, "references") : null) ??
    null;
  const receivedAt =
    pickString(body, ["received_at", "receivedAt", "date", "Date"]) ?? null;
  const provider =
    pickString(body, ["provider", "source"]) ??
    (body.From && body.TextBody !== undefined ? "postmark" : "webhook");
  const businessId =
    pickString(body, ["business_id", "businessId"]) ??
    null;
  const leadId = pickString(body, ["lead_id", "leadId"]) ?? null;
  const rawAutoSubmitted = body.auto_submitted ?? body.autoSubmitted;
  const autoSubmitted =
    typeof rawAutoSubmitted === "boolean"
      ? rawAutoSubmitted
      : typeof rawAutoSubmitted === "string"
        ? rawAutoSubmitted
        : null;

  return {
    provider,
    businessId: businessId && UUID_RE.test(businessId) ? businessId : null,
    leadId: leadId && UUID_RE.test(leadId) ? leadId : null,
    from,
    to,
    cc,
    subject,
    text,
    html,
    messageId,
    inReplyTo,
    references,
    headers,
    receivedAt,
    autoSubmitted,
  };
}

type ResolvedTarget =
  | {
      businessId: string;
      lead: Row;
      business: Row;
    }
  | { skipped: string };

async function fetchLeadById(
  supabase: AdminClient,
  leadId: string,
  businessId?: string | null,
): Promise<Row | null> {
  if (!UUID_OR_ANY_KEY_RE.test(leadId)) return null;
  let query = supabase
    .from("leads")
    .select("id, business_id, contact_email, status, replied_at, reply_category, disqualifier_reason")
    .eq("id", leadId);
  if (businessId) query = query.eq("business_id", businessId);
  const { data } = await query.maybeSingle();
  return (data as Row | null) ?? null;
}

async function fetchBusinessOwn(
  supabase: AdminClient,
  businessId: string,
): Promise<Row | null> {
  if (!UUID_OR_ANY_KEY_RE.test(businessId)) return null;
  const { data } = await supabase
    .from("businesses")
    .select("id, sender_email, smtp_username, imap_username, email_provider")
    .eq("id", businessId)
    .maybeSingle();
  return (data as Row | null) ?? null;
}

async function findLeadByEmail(
  supabase: AdminClient,
  fromEmail: string,
  opts: { businessId?: string | null; businessIds?: string[] | null },
): Promise<Row[]> {
  let query = supabase
    .from("leads")
    .select("id, business_id, contact_email, status, replied_at, reply_category, disqualifier_reason")
    .ilike("contact_email", fromEmail)
    .in("status", ["contacted", "replied"])
    .limit(5);
  if (opts.businessId) query = query.eq("business_id", opts.businessId);
  else if (opts.businessIds && opts.businessIds.length > 0) {
    query = query.in("business_id", opts.businessIds);
  }
  const { data } = await query;
  return (data ?? []) as Row[];
}

async function chooseLead(
  supabase: AdminClient,
  leads: Row[],
): Promise<Row | null> {
  if (leads.length === 0) return null;
  if (leads.length === 1) return leads[0];
  const ids = leads.map((lead) => String(lead.id));
  const { data: sends } = await supabase
    .from("email_sends")
    .select("lead_id, business_id, sent_at")
    .in("lead_id", ids)
    .order("sent_at", { ascending: false })
    .limit(10);
  for (const send of (sends ?? []) as Row[]) {
    const match = leads.find(
      (lead) =>
        String(lead.id) === String(send.lead_id) &&
        String(lead.business_id) === String(send.business_id),
    );
    if (match) return match;
  }
  // No send history to separate them. Skip rather than attach the reply to
  // the wrong business.
  return null;
}

async function findBusinessIdsByRecipients(
  supabase: AdminClient,
  recipients: string[],
): Promise<string[]> {
  const uniq = recipients.slice(0, 8);
  if (uniq.length === 0) return [];
  const filters: string[] = [];
  for (const email of uniq) {
    const safe = email.replace(/[,()]/g, "");
    if (!safe) continue;
    filters.push(
      `sender_email.ilike.${safe}`,
      `imap_username.ilike.${safe}`,
      `smtp_username.ilike.${safe}`,
    );
  }
  if (filters.length === 0) return [];
  const { data } = await supabase
    .from("businesses")
    .select("id, sender_email, smtp_username, imap_username")
    .or(filters.join(","))
    .limit(5);
  return Array.from(new Set(((data ?? []) as Row[]).map((row) => String(row.id))));
}

function isOwnAddress(business: Row, fromEmail: string): boolean {
  const own = new Set<string>();
  for (const value of [business.sender_email, business.smtp_username, business.imap_username]) {
    if (typeof value === "string" && value.includes("@")) {
      for (const email of extractEmailAddresses(value)) own.add(email);
    }
  }
  const defaultFrom = getEnvValue("DEFAULT_FROM_EMAIL");
  if (defaultFrom) for (const email of extractEmailAddresses(defaultFrom)) own.add(email);
  return own.has(fromEmail);
}

async function resolveTarget(
  supabase: AdminClient,
  input: InboundReplyInput,
  fromEmail: string,
  toEmails: string[],
  referenceIds: string[],
): Promise<ResolvedTarget> {
  const explicitBusinessId =
    input.businessId && UUID_RE.test(input.businessId) ? input.businessId : null;
  const explicitLeadId = input.leadId && UUID_RE.test(input.leadId) ? input.leadId : null;

  if (explicitLeadId) {
    const lead = await fetchLeadById(supabase, explicitLeadId, explicitBusinessId);
    if (!lead) return { skipped: "lead_not_found" };
    const business = await fetchBusinessOwn(supabase, String(lead.business_id));
    if (!business) return { skipped: "business_not_found" };
    return { businessId: String(lead.business_id), lead, business };
  }

  // 1) Link by In-Reply-To / References against our own outbound Message-ID.
  if (referenceIds.length > 0) {
    let sendQuery = supabase
      .from("email_sends")
      .select("business_id, lead_id, sent_at")
      .in("rfc_message_id", referenceIds)
      .order("sent_at", { ascending: false })
      .limit(1);
    if (explicitBusinessId) sendQuery = sendQuery.eq("business_id", explicitBusinessId);
    const { data: sendRows } = await sendQuery;
    const send = ((sendRows ?? []) as Row[])[0];
    if (send) {
      const lead = await fetchLeadById(supabase, String(send.lead_id), String(send.business_id));
      const business = lead
        ? await fetchBusinessOwn(supabase, String(send.business_id))
        : null;
      if (lead && business) {
        return { businessId: String(send.business_id), lead, business };
      }
    }
  }

  // 2) Match the lead by sender email, narrowed by the receiving business(es).
  const candidateBusinessIds = explicitBusinessId
    ? [explicitBusinessId]
    : await findBusinessIdsByRecipients(supabase, toEmails);

  if (candidateBusinessIds.length > 0) {
    const leads = await findLeadByEmail(supabase, fromEmail, {
      businessIds: candidateBusinessIds,
    });
    const lead = await chooseLead(supabase, leads);
    if (!lead) return { skipped: "unknown_sender" };
    const business = await fetchBusinessOwn(supabase, String(lead.business_id));
    if (!business) return { skipped: "business_not_found" };
    return { businessId: String(lead.business_id), lead, business };
  }

  // 3) No recipient match: only accept a reply when exactly one contacted lead
  //    uses this sender address across the workspace.
  if (!explicitBusinessId) {
    const leads = await findLeadByEmail(supabase, fromEmail, {});
    if (leads.length === 1) {
      const lead = leads[0];
      const business = await fetchBusinessOwn(supabase, String(lead.business_id));
      if (business) return { businessId: String(lead.business_id), lead, business };
    } else if (leads.length > 1) {
      const lead = await chooseLead(supabase, leads);
      if (lead) {
        const business = await fetchBusinessOwn(supabase, String(lead.business_id));
        if (business) return { businessId: String(lead.business_id), lead, business };
      }
      return { skipped: "ambiguous_lead" };
    }
  }

  return { skipped: "unmatched" };
}

/**
 * Classify and store one inbound reply. Returns 'skipped' for messages that do
 * not map to a contacted lead. Duplicate deliveries are a no-op.
 */
export async function ingestInboundReply(
  supabase: AdminClient,
  input: InboundReplyInput,
): Promise<ReplyIngestResult> {
  const headers = normalizeHeaders(input.headers);
  const fromEmails = extractEmailAddresses(input.from ?? (headers ? readHeader(headers, "from") : null));
  const fromEmail = fromEmails[0];
  if (!fromEmail) return { status: "skipped", reason: "invalid_from" };

  const toEmails = Array.from(
    new Set([
      ...extractEmailAddresses(input.to),
      ...extractEmailAddresses(readHeader(headers, "delivered-to")),
      ...extractEmailAddresses(readHeader(headers, "x-original-to")),
      ...extractEmailAddresses(readHeader(headers, "envelope-to")),
    ]),
  );

  const referenceIds = Array.from(
    new Set([
      ...extractMessageIds(input.inReplyTo),
      ...extractMessageIds(input.references),
      ...extractMessageIds(readHeader(headers, "in-reply-to")),
      ...extractMessageIds(readHeader(headers, "references")),
    ]),
  ).slice(0, 20);

  const target = await resolveTarget(supabase, input, fromEmail, toEmails, referenceIds);
  if ("skipped" in target) return { status: "skipped", reason: target.skipped };

  const { lead, business } = target;
  if (isOwnAddress(business, fromEmail)) {
    return { status: "skipped", reason: "self_message" };
  }

  const autoSubmitted =
    typeof input.autoSubmitted === "boolean"
      ? input.autoSubmitted
      : typeof input.autoSubmitted === "string"
        ? !/^no\b/i.test(input.autoSubmitted.trim())
        : headerLooksAutoSubmitted(headers);

  const subject = (input.subject ?? readHeader(headers, "subject") ?? "").trim().slice(0, 500);
  const rawText = (input.text ?? "").trim();
  const rawHtml = (input.html ?? "").trim();
  const plainFallback = rawText || htmlToPlainText(rawHtml);
  const cleanBody = cleanReplyText(plainFallback);
  const bodyText = plainFallback.slice(0, 20000);
  const snippet = replySnippet(cleanBody || plainFallback).slice(0, 500) || null;

  const receivedDate = input.receivedAt ? new Date(input.receivedAt) : new Date();
  const receivedAtIso = Number.isFinite(receivedDate.getTime())
    ? receivedDate.toISOString()
    : new Date().toISOString();

  const messageId = normalizeMessageId(
    input.messageId ?? readHeader(headers, "message-id"),
  );
  const dedupeKey = buildReplyDedupeKey({
    messageId,
    fromEmail,
    subject,
    receivedAtIso,
    bodyText,
  });

  const classification = await classifyReply({
    subject,
    text: rawText,
    html: rawHtml,
    autoSubmitted,
  });
  if (!isReplyCategory(classification.category)) {
    return { status: "skipped", reason: "classification_failed" };
  }

  const inReplyTo = normalizeMessageId(
    input.inReplyTo ?? readHeader(headers, "in-reply-to"),
  );
  const provider = (input.provider || "webhook").slice(0, 40);
  const toEmail = toEmails[0] ?? null;

  // The generated types can't say so, but the function accepts null for the "as string" ones.
  const { data, error } = await supabase.rpc("record_lead_reply", {
    p_business_id: target.businessId,
    p_lead_id: String(lead.id),
    p_provider: provider,
    p_message_id: messageId as string,
    p_dedupe_key: dedupeKey,
    p_in_reply_to: inReplyTo as string,
    p_from_email: fromEmail,
    p_to_email: toEmail as string,
    p_subject: (subject || null) as string,
    p_body_text: (bodyText || null) as string,
    p_snippet: snippet as string,
    p_category: classification.category,
    p_category_source: classification.source,
    p_needs_review: classification.needsReview,
    p_auto_submitted: autoSubmitted,
    p_opt_out: classification.optOut,
    p_received_at: receivedAtIso,
  });
  if (error) throw new Error(`record_lead_reply_failed: ${error.message}`);

  const result = (Array.isArray(data) ? data[0] : data) as Row | null;
  if (!result) throw new Error("record_lead_reply_failed: empty_result");
  if (result.duplicate) {
    return {
      status: "duplicate",
      reply_id: (result.reply_id as string | null | undefined) ?? null,
      lead_id: String(lead.id),
      business_id: target.businessId,
    };
  }

  return {
    status: "recorded",
    reply_id: String(result.reply_id),
    lead_id: String(lead.id),
    business_id: target.businessId,
    category: classification.category,
    category_source: classification.source,
    needs_review: classification.needsReview,
    opt_out: classification.optOut,
    cancelled_drafts: Number(result.cancelled_drafts ?? 0),
  };
}
