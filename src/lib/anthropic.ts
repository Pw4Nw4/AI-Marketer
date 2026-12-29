import Anthropic from "@anthropic-ai/sdk";
import { env } from "./env";

let _anthropic: Anthropic | null = null;

/** Lazily create the Claude client so importing this module never needs the key. */
export function getAnthropic(): Anthropic {
  if (!_anthropic) {
    _anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  }
  return _anthropic;
}

export const MODELS = {
  primary: process.env.ANTHROPIC_MODEL_PRIMARY || "claude-opus-4-7",
  cheap: process.env.ANTHROPIC_MODEL_CHEAP || "claude-haiku-4-5",
} as const;

export type TaskKind =
  | "icp_generation"
  | "plan_generation"
  | "agent_loop"
  | "email_copy"
  | "lead_fit_score"
  | "event_classify";

export function modelForTask(task: TaskKind): string {
  switch (task) {
    case "lead_fit_score":
    case "event_classify":
      return MODELS.cheap;
    default:
      return MODELS.primary;
  }
}

/**
 * Wrap a long, stable system prompt as a cacheable block.
 * Anthropic charges 90% less for cache reads on subsequent calls within ~5 min.
 */
export function cachedSystem(text: string): Anthropic.Messages.TextBlockParam {
  return {
    type: "text",
    text,
    cache_control: { type: "ephemeral" },
  };
}

export type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
};

export function emptyUsage(): Usage {
  return {
    input_tokens: 0,
    output_tokens: 0,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
  };
}

export function addUsage(a: Usage, b: Anthropic.Messages.Usage | undefined | null): Usage {
  if (!b) return a;
  return {
    input_tokens: a.input_tokens + (b.input_tokens ?? 0),
    output_tokens: a.output_tokens + (b.output_tokens ?? 0),
    cache_creation_input_tokens:
      a.cache_creation_input_tokens + (b.cache_creation_input_tokens ?? 0),
    cache_read_input_tokens: a.cache_read_input_tokens + (b.cache_read_input_tokens ?? 0),
  };
}

// Approximate per-million-token prices (USD). Keep updated; used only for display.
const PRICES_USD_PER_M = {
  "claude-opus-4-7": { in: 15, out: 75, cache_write: 18.75, cache_read: 1.5 },
  "claude-haiku-4-5": { in: 1, out: 5, cache_write: 1.25, cache_read: 0.1 },
} as const;

export function estimateCost(model: string, usage: Usage): number {
  const p = PRICES_USD_PER_M[model as keyof typeof PRICES_USD_PER_M];
  if (!p) return 0;
  const cost =
    (usage.input_tokens * p.in +
      usage.output_tokens * p.out +
      usage.cache_creation_input_tokens * p.cache_write +
      usage.cache_read_input_tokens * p.cache_read) /
    1_000_000;
  return Math.round(cost * 10000) / 10000;
}
