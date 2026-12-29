import { getEnvValue } from "@/lib/env";
import { getAnthropic, MODELS } from "@/lib/anthropic";
import { safeJsonParse } from "@/lib/prompts/render";

export type ReplyCategory = "interested" | "not_interested" | "out_of_office";
export type ReplyCategorySource = "rules" | "ai" | "fallback";

export type ReplySignalInput = {
  subject: string;
  text: string;
  html?: string | null;
  autoSubmitted?: boolean;
};

export type ReplyClassification = {
  category: ReplyCategory;
  source: ReplyCategorySource;
  needsReview: boolean;
  optOut: boolean;
};

export const REPLY_CATEGORIES: ReplyCategory[] = [
  "interested",
  "not_interested",
  "out_of_office",
];

export function isReplyCategory(value: unknown): value is ReplyCategory {
  return typeof value === "string" && (REPLY_CATEGORIES as string[]).includes(value);
}

export function htmlToPlainText(html: string): string {
  return (html ?? "")
    .replace(/<(script|style|head)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Keep only the new reply text. Quoted history, signatures, and "On ... wrote:"
 * blocks make classification noisy, so they are removed first.
 */
export function cleanReplyText(raw: string): string {
  const text = (raw ?? "").replace(/\r\n?/g, "\n");
  const kept: string[] = [];
  for (const line of text.split("\n")) {
    if (/^\s*>/.test(line)) continue;
    if (/^\s*--\s*$/.test(line)) break;
    if (/^\s*_{5,}\s*$/.test(line)) break;
    if (/^\s*-{2,}\s*(?:Original Message|Forwarded message)\s*-{2,}\s*$/i.test(line)) break;
    if (/^\s*On .+ wrote:\s*$/i.test(line)) break;
    kept.push(line);
  }
  let out = kept.join("\n");
  // Drop an Outlook/Gmail style quoted header block left at the bottom.
  out = out.replace(
    /\n(?:From|Sent|Date|To|Subject):[^\n]*(?:\n(?:From|Sent|Date|To|Subject):[^\n]*)*\s*$/i,
    "",
  );
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

export function replySnippet(cleanText: string, maxLength = 400): string {
  const flat = cleanText.replace(/\s+/g, " ").trim();
  if (flat.length <= maxLength) return flat;
  return `${flat.slice(0, maxLength - 1).trimEnd()}…`;
}

type WeightedPattern = [RegExp, number];

const OPT_OUT_PATTERNS: RegExp[] = [
  /\bunsubscribe\b/i,
  /\bopt[- ]?out\b/i,
  /\bremove me\b/i,
  /\bremove (?:us|my (?:email|address|name))\b/i,
  /\btake me off\b/i,
  /\b(?:stop|cease) (?:emailing|sending|contacting|messaging|spamming)\b/i,
  /\b(?:do not|don't|dont) (?:contact|email|message|send)(?: me| us)?\b/i,
  /\bno more (?:emails|messages|follow[- ]?ups)\b/i,
  /\bplease stop\b/i,
];

const OUT_OF_OFFICE_PATTERNS: WeightedPattern[] = [
  [/\bout of (?:the )?office\b/i, 4],
  [/\b(?:automatic|auto)[- ]?(?:reply|response|responder)\b/i, 4],
  [/\bauto[- ]?generated\b/i, 2],
  [/\b(?:on|for) (?:annual |maternity |paternity |parental |sick )?leave\b/i, 3],
  [/\b(?:on )?vacation\b/i, 3],
  [/\b(?:on )?holiday\b/i, 2],
  [/\baway from (?:the )?office\b/i, 3],
  [/\b(?:i(?:'m| am)|we(?:'re| are)) (?:currently )?(?:away|out|traveling|travelling)\b/i, 3],
  [/\blimited access to (?:e-?mail|my inbox)\b/i, 4],
  [/\b(?:will|shall) (?:be )?(?:return|returning|be back|reply|respond)\b/i, 2],
  [/\breturn(?:ing)? (?:to (?:the )?office|on|date)\b/i, 2],
  [/\bback (?:in|to) (?:the )?office\b/i, 2],
  [/\b(?:e-?mails?|messages?) (?:will|may) not be (?:monitored|read|checked)\b/i, 4],
  [/\bthis (?:is an?|message is an?) automated\b/i, 3],
  [/\b(?:response|reply) (?:may|will) be delayed\b/i, 2],
  [/\bdelayed (?:response|reply)\b/i, 1],
  [/\b(?:i(?:'ll| will)|will) (?:be )?away until\b/i, 4],
  [/\b(?:traveling|travelling|business trip)\b/i, 1],
  [/\b(?:currently )?unavailable\b/i, 1],
];

const NOT_INTERESTED_PATTERNS: WeightedPattern[] = [
  [/\bnot (?:really |at all )?interested\b/i, 5],
  [/\bno (?:longer )?interest(?:ed)?\b/i, 4],
  [/\bno,?\s+thanks?\b/i, 4],
  [/\bno thank you\b/i, 4],
  [/\bnot (?:a )?(?:good )?fit\b/i, 4],
  [/\bnot the right fit\b/i, 4],
  [/\bnot (?:looking|in the market) (?:for|to)\b/i, 4],
  [/\bwe (?:don'?t|do not) (?:need|have a need|require|buy)\b/i, 4],
  [/\bno (?:need|requirement|interest|budget)\b/i, 3],
  [/\b(?:not|isn'?t|aren'?t) (?:relevant|applicable) (?:to|for) (?:us|me|our)\b/i, 4],
  [/\bnot (?:the )?right (?:person|contact)\b/i, 3],
  [/\bwrong (?:person|contact)\b/i, 3],
  [/\bpass on (?:this|your|the)\b/i, 4],
  [/\b(?:i'?ll|we'?ll) pass\b/i, 4],
  [/\bnot accepting\b/i, 2],
  [/\bwe(?:'re| are) all set\b/i, 4],
  [/\bwe already have\b/i, 3],
  [/\bnot a priority\b/i, 3],
  [/\bdecline\b/i, 2],
  [/\bplease (?:do not|don't) follow up\b/i, 4],
];

const INTERESTED_PATTERNS: WeightedPattern[] = [
  [/\binterested\b/i, 3],
  [/\btell me more\b/i, 5],
  [
    /\bsend (?:me |over |us )?(?:more )?(?:info|information|details|pricing|deck|case stud(?:y|ies)|your (?:pricing|deck|site|website))\b/i,
    5,
  ],
  [/\b(?:can|could|would) you (?:send|share|tell)\b/i, 2],
  [
    /\b(?:happy|glad|love|keen) to (?:chat|talk|connect|learn|hear|discuss|meet|schedule|set up)\b/i,
    5,
  ],
  [/\bwould love to\b/i, 3],
  [/\blet'?s (?:talk|chat|connect|meet|schedule|set up|do it|jump on|hop on)\b/i, 5],
  [/\b(?:book|schedule|set up) a (?:call|meeting|time|chat|demo)\b/i, 5],
  [/\b(?:are|is) (?:you|this) (?:available|free|open)\b/i, 2],
  [/\bworks for me\b/i, 4],
  [/\bsounds (?:good|great|interesting)\b/i, 4],
  [/\b(?:i'?m|we'?re|i am|we are) (?:open to|keen|ready|happy|glad)\b/i, 3],
  [/\bopen to (?:chat|talk|learn|hear|a call|discussing|exploring)\b/i, 4],
  [/\bwhat(?:'s| is) (?:your|the) (?:pricing|price|cost)\b/i, 4],
  [/\bhow much (?:does|do|is|would)\b/i, 2],
  [/\b(?:demo|walkthrough|walk-through)\b/i, 2],
  [/\bcircle back\b/i, 2],
  [/\b(?:follow|reach) out (?:to me )?(?:next|after|in)\b/i, 2],
  [/\b(?:call|reach) me (?:at|on)\b/i, 3],
  [/\b(?:i'?d|i would) (?:like|love) to (?:learn|hear|know|see|book|schedule|talk|chat)\b/i, 4],
];

export type RuleResult = ReplyClassification & { scores: Record<ReplyCategory, number> };

/**
 * Deterministic classifier. Strong signals are returned immediately; ties and
 * weak replies return null so the caller can ask Claude or use a safe fallback.
 */
export function classifyReplyRules(input: ReplySignalInput): RuleResult | null {
  const subject = (input.subject ?? "").trim();
  const rawBody = (input.text ?? "").trim() || htmlToPlainText(input.html ?? "");
  const body = cleanReplyText(rawBody);
  const combined = `${subject}\n${body}`;

  const scores: Record<ReplyCategory, number> = {
    interested: 0,
    not_interested: 0,
    out_of_office: 0,
  };

  // Auto-replies often quote our original footer ("Not interested? Unsubscribe").
  // Trust the Auto-Submitted header and do not treat that as an opt-out.
  const optOut = !input.autoSubmitted && OPT_OUT_PATTERNS.some((pattern) => pattern.test(combined));
  if (optOut) {
    scores.not_interested += 10;
  }
  if (input.autoSubmitted) scores.out_of_office += 5;

  for (const [pattern, weight] of OUT_OF_OFFICE_PATTERNS) {
    if (pattern.test(combined)) scores.out_of_office += weight;
  }
  for (const [pattern, weight] of NOT_INTERESTED_PATTERNS) {
    if (pattern.test(combined)) scores.not_interested += weight;
  }
  for (const [pattern, weight] of INTERESTED_PATTERNS) {
    if (pattern.test(combined)) scores.interested += weight;
  }

  const shortBody = body.replace(/^[\s"'“”]+|[\s"'“”]+$/g, "");
  if (shortBody.length > 0 && shortBody.length <= 80) {
    if (/^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|sounds good|happy to|interested|let'?s do it|let'?s talk|works for me)[\s!.,]*$/i.test(shortBody)) {
      scores.interested += 4;
    } else if (/^(?:yes|yeah|yep|sure)[,!.]\s+\S/i.test(shortBody)) {
      scores.interested += 2;
    }
    if (/^(?:no|nope|no thanks|no thank you|not now)[\s!.,]*$/i.test(shortBody)) {
      scores.not_interested += 4;
    }
  }

  const ranked = REPLY_CATEGORIES.map((category) => ({
    category,
    score: scores[category],
  })).sort((a, b) => b.score - a.score);
  const top = ranked[0];
  const second = ranked[1];

  if (top.score >= 2 && top.score > second.score) {
    return {
      category: top.category,
      source: "rules",
      needsReview: false,
      optOut,
      scores,
    };
  }
  // A clear opt-out always wins, even when other phrases are present.
  if (optOut) {
    return {
      category: "not_interested",
      source: "rules",
      needsReview: false,
      optOut: true,
      scores,
    };
  }
  return null;
}

function fallbackClassification(
  input: ReplySignalInput,
  scores?: Record<ReplyCategory, number>,
): ReplyClassification {
  const s = scores ?? {
    interested: 0,
    not_interested: 0,
    out_of_office: input.autoSubmitted ? 1 : 0,
  };
  const ranked = REPLY_CATEGORIES.map((category) => ({
    category,
    score: s[category],
  })).sort((a, b) => b.score - a.score);
  if (ranked[0].score <= 0) {
    // No signal and no model available. Put it in Interested with a review flag
    // so a human checks it instead of silently losing the reply.
    return {
      category: "interested",
      source: "fallback",
      needsReview: true,
      optOut: false,
    };
  }
  // Prefer out-of-office over a weak generic "interested", then not-interested.
  const priority: ReplyCategory[] = ["out_of_office", "not_interested", "interested"];
  const bestScore = ranked[0].score;
  const tied = ranked.filter((entry) => entry.score === bestScore).map((entry) => entry.category);
  const category = priority.find((value) => tied.includes(value)) ?? ranked[0].category;
  return {
    category,
    source: "fallback",
    needsReview: true,
    optOut: false,
  };
}

async function classifyWithAi(input: ReplySignalInput): Promise<ReplyCategory | null> {
  if (!getEnvValue("ANTHROPIC_API_KEY")) return null;
  const subject = (input.subject ?? "").trim();
  const rawBody = (input.text ?? "").trim() || htmlToPlainText(input.html ?? "");
  const body = cleanReplyText(rawBody).slice(0, 2000);
  try {
    const res = await getAnthropic().messages.create({
      model: MODELS.cheap,
      max_tokens: 30,
      temperature: 0,
      system:
        'You sort replies to a B2B cold sales email into exactly one category: "interested", "not_interested", or "out_of_office". "out_of_office" includes automatic replies, vacation, leave, and delayed-response notices. "not_interested" includes declines, opt-outs, wrong-person replies, and "not now". "interested" is a positive human response that asks for more or agrees to talk. Return JSON only: {"category":"..."}',
      messages: [
        {
          role: "user",
          content: JSON.stringify({ subject, body }),
        },
      ],
    });
    const text = res.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .filter(Boolean)
      .join("\n");
    const parsed = safeJsonParse<{ category?: unknown }>(text);
    return parsed && isReplyCategory(parsed.category) ? parsed.category : null;
  } catch {
    return null;
  }
}

/**
 * Classify a reply: clear rules first, then the cheap Claude model for
 * ambiguous text, then a safe fallback that flags the reply for review.
 */
export async function classifyReply(input: ReplySignalInput): Promise<ReplyClassification> {
  const rules = classifyReplyRules(input);
  if (rules) {
    return {
      category: rules.category,
      source: rules.source,
      needsReview: rules.needsReview,
      optOut: rules.optOut,
    };
  }

  const aiCategory = await classifyWithAi(input);
  if (aiCategory) {
    return { category: aiCategory, source: "ai", needsReview: false, optOut: false };
  }
  return fallbackClassification(input);
}
