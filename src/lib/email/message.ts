/** Helpers for rendering outbound email. Pure and safe to use on the server. */

/**
 * Stable RFC 5322 Message-ID for an outbound draft. Reply matching uses this
 * value in In-Reply-To / References, independent of the provider message id.
 */
export function buildOutboundMessageId(draftId: string, fromEmail: string): string {
  const rawDomain = (fromEmail.split("@")[1] ?? "f09reach.local").trim().toLowerCase();
  const domain = rawDomain.replace(/[^a-z0-9.-]/g, "") || "f09reach.local";
  return `<f09-${draftId}@${domain}>`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Minimal markdown renderer: paragraphs and line breaks, all text escaped. */
export function markdownToHtml(md: string): string {
  const escaped = escapeHtml(md.trim());
  return escaped
    .split(/\n\s*\n/)
    .map((paragraph) => `<p>${paragraph.replace(/\n/g, "<br/>")}</p>`)
    .join("\n");
}

export type OutboundEmailParts = {
  subject: string;
  bodyMarkdown: string;
  businessName: string;
  mailingAddress: string;
  unsubscribeUrl: string;
  preheader?: string | null;
};

/**
 * Build the final HTML and plain-text body. The unsubscribe link and physical
 * mailing address are appended here so every outgoing email carries both.
 */
export function composeOutboundEmail(parts: OutboundEmailParts): { html: string; text: string } {
  const bodyMd = parts.bodyMarkdown.trim();
  const safeBusiness = escapeHtml(parts.businessName.trim() || "F09 Reach");
  const safeAddress = escapeHtml(parts.mailingAddress.trim());
  const safeUnsub = escapeHtml(parts.unsubscribeUrl);

  const html = [
    markdownToHtml(bodyMd),
    `<hr style="margin-top:24px;border:none;border-top:1px solid #e5e7eb"/>`,
    `<p style="font-size:12px;line-height:1.5;color:#6b7280">`,
    `${safeBusiness}<br/>${safeAddress}<br/>`,
    `Not interested? <a href="${safeUnsub}">Unsubscribe</a> and we will not email you again.`,
    `</p>`,
  ].join("\n");

  const text = [
    bodyMd,
    "",
    "--",
    parts.businessName.trim() || "F09 Reach",
    parts.mailingAddress.trim(),
    `Not interested? Unsubscribe and we will not email you again: ${parts.unsubscribeUrl}`,
  ].join("\n");

  return { html, text };
}
