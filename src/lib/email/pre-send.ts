/**
 * Deterministic pre-send gate for F09 Reach.
 *
 * This module is pure TypeScript with no framework imports. It runs before a
 * draft can be auto-approved and again in the send worker before every email.
 * A failed check never sends; autopilot drafts are held for human review and
 * manually approved drafts fail with the reason attached.
 */

export type PreSendInput = {
  subject: string;
  bodyMarkdown: string;
  recipientEmail?: string | null;
  recipientCompanyDomain?: string | null;
  senderEmail?: string | null;
  senderName?: string | null;
  websiteUrl?: string | null;
  allowedLinkDomains?: string[] | null;
  mailingAddress?: string | null;
};

export type PreSendResult = {
  ok: boolean;
  reasons: string[];
};

const EMAIL_RE = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]{2,}$/;

const PLACEHOLDER_RE =
  /\{\{[^{}]*\}\}|\{%[^%]*%\}|<<[^>]+>>|\[(?:company|first[\s_-]?name|last[\s_-]?name|full[\s_-]?name|name|role|job[\s_-]?title|title|email|industry|city|country)\]|\b(?:TODO|TBD|INSERT_[A-Z_]+|YOUR_[A-Z_]+)\b/i;

const HTML_TAG_RE = /<[a-z!/][^>]*>/i;

const BANNED_PATTERNS: Array<[string, RegExp]> = [
  ["hope this finds you well", /hope (?:this|you) (?:email )?finds you well/i],
  ["hope you are doing well", /hope (?:you(?:'| a)?re|you are) doing well/i],
  ["i came across your", /i came across your/i],
  ["act now", /\bact now\b/i],
  ["limited time", /\blimited[- ]time\b/i],
  ["guaranteed", /\bguarantee[d]?\b/i],
  ["risk-free", /\brisk[- ]free\b/i],
  ["100% free", /\b100%\s*free\b/i],
  ["click here", /\bclick here\b/i],
  ["buy now", /\bbuy now\b/i],
  ["make money", /\bmake money\b/i],
  ["no obligation", /\bno obligation\b/i],
  ["this is not spam", /\bthis is not spam\b/i],
  ["special promotion", /\bspecial promotion\b/i],
  ["dear sir/madam", /\bdear (?:sir|madam|sir or madam|sir\/madam)\b/i],
];

const MONEY_REQUEST_RE =
  /\b(?:wire (?:transfer|funds?|money)|bank transfer|routing number|account number|iban|bitcoin|crypto wallet|usdt|gift cards?|zelle|venmo|cash app|western union|moneygram|send money|bank details|payment details)\b/i;

const OBFUSCATED_LINK_RE =
  /\b[a-z0-9-]+\s+(?:dot|\[\.\]|\(\.\))\s+(?:com|net|org|io|ai|co|app|dev|xyz|info|biz)\b/i;

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi;
const BARE_DOMAIN_RE =
  /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|io|ai|co|app|dev|xyz|info|biz|us|uk|ca|au|de|fr|es|eu|shop|site|online)(?:\/[^\s<>"')\]]*)?/gi;
const EMAIL_STRIP_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const PHONE_RE = /\+?\d[\d().\-\s]{7,}\d/g;

export function normalizeDomain(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (!value) return null;
  try {
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)) {
      return null;
    }
    return host;
  } catch {
    return null;
  }
}

export function normalizeAllowedDomains(values: string[] | null | undefined): string[] {
  const out = new Set<string>();
  for (const value of values ?? []) {
    // Accept one domain per line even when a caller passes a single string.
    for (const part of String(value).split(/[\n,]+/)) {
      const domain = normalizeDomain(part);
      if (domain) out.add(domain);
    }
  }
  return Array.from(out);
}

export function extractDomainsFromText(text: string): string[] {
  const withoutEmails = text.replace(EMAIL_STRIP_RE, " ");
  const raw = [
    ...(withoutEmails.match(URL_RE) ?? []),
    ...(withoutEmails.match(BARE_DOMAIN_RE) ?? []),
  ];
  const domains = new Set<string>();
  for (const link of raw) {
    const domain = normalizeDomain(link);
    if (domain) domains.add(domain);
  }
  return Array.from(domains);
}

function domainIsAllowed(domain: string, allowed: string[]): boolean {
  return allowed.some((a) => domain === a || domain.endsWith(`.${a}`));
}

export function isValidEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  if (/[\r\n]/.test(email)) return false;
  return EMAIL_RE.test(email.trim());
}

export function buildAllowedLinkDomains(input: {
  senderEmail?: string | null;
  websiteUrl?: string | null;
  recipientCompanyDomain?: string | null;
  allowedLinkDomains?: string[] | null;
}): string[] {
  const out = new Set<string>();
  const add = (value: string | null | undefined) => {
    const domain = normalizeDomain(value ?? "");
    if (domain) out.add(domain);
  };

  const senderEmail = input.senderEmail?.trim().toLowerCase();
  if (senderEmail && senderEmail.includes("@")) add(senderEmail.split("@")[1]);
  const website = input.websiteUrl?.trim();
  if (website) {
    try {
      add(new URL(website.includes("://") ? website : `https://${website}`).hostname);
    } catch {
      // Ignore an invalid website value; it is checked elsewhere.
    }
  }
  add(input.recipientCompanyDomain ?? null);
  for (const domain of normalizeAllowedDomains(input.allowedLinkDomains)) out.add(domain);
  return Array.from(out);
}

export function runPreSendGate(input: PreSendInput): PreSendResult {
  const reasons = new Set<string>();
  const subject = (input.subject ?? "").trim();
  const body = (input.bodyMarkdown ?? "").trim();
  const senderEmail = (input.senderEmail ?? "").trim().toLowerCase();
  const senderName = (input.senderName ?? "").trim();
  const recipientEmail = (input.recipientEmail ?? "").trim().toLowerCase();
  const mailingAddress = (input.mailingAddress ?? "").trim();

  if (!subject) reasons.add("subject_missing");
  if (subject.length > 100) reasons.add("subject_too_long");
  if (/[\r\n]/.test(subject)) reasons.add("subject_line_break");
  if (/^\s*(?:re|fw|fwd)\s*:/i.test(subject)) reasons.add("fake_reply_subject");

  if (body.length < 30) reasons.add("body_too_short");
  if (body.length > 2000) reasons.add("body_too_long");

  if (!isValidEmail(recipientEmail)) reasons.add("missing_or_invalid_recipient_email");
  if (!isValidEmail(senderEmail)) reasons.add("invalid_sender_email");
  if (senderEmail.endsWith("@example.com") || senderEmail.endsWith("@example.org")) {
    reasons.add("placeholder_sender_email");
  }
  if (!senderName || senderName.length > 120 || /[\r\n<>]/.test(senderName)) {
    reasons.add("invalid_sender_name");
  }
  if (!mailingAddress) reasons.add("missing_mailing_address");

  const combined = `${subject}\n${body}`;
  if (PLACEHOLDER_RE.test(combined)) reasons.add("unfilled_placeholder");
  if (HTML_TAG_RE.test(combined)) reasons.add("html_not_allowed");

  for (const [name, pattern] of BANNED_PATTERNS) {
    if (pattern.test(combined)) reasons.add(`banned_phrase:${name}`);
  }

  if (MONEY_REQUEST_RE.test(combined)) reasons.add("money_request");
  if (OBFUSCATED_LINK_RE.test(combined)) reasons.add("link_not_allowed:obfuscated");

  const phoneCandidates = combined.match(PHONE_RE) ?? [];
  if (phoneCandidates.some((candidate) => (candidate.match(/\d/g) ?? []).length >= 9)) {
    reasons.add("phone_number");
  }

  const withoutEmails = combined.replace(EMAIL_STRIP_RE, " ");
  const linkMatches = withoutEmails.match(URL_RE) ?? [];
  const linkCount =
    linkMatches.length + (withoutEmails.replace(URL_RE, " ").match(BARE_DOMAIN_RE) ?? []).length;
  if (linkCount > 2) reasons.add("too_many_links");

  const allowedDomains = buildAllowedLinkDomains({
    senderEmail,
    websiteUrl: input.websiteUrl,
    recipientCompanyDomain: input.recipientCompanyDomain,
    allowedLinkDomains: input.allowedLinkDomains,
  });
  for (const domain of extractDomainsFromText(combined)) {
    if (!domainIsAllowed(domain, allowedDomains)) {
      reasons.add(`link_not_allowed:${domain}`);
    }
  }

  const list = Array.from(reasons);
  return { ok: list.length === 0, reasons: list };
}
