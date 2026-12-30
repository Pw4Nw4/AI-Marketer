import type Anthropic from "@anthropic-ai/sdk";

export type AgentContext = {
  runId: string;
  businessId: string;
  /** Service-role Supabase client. Bypasses RLS. */
  supabase: ReturnType<typeof import("@/lib/supabase/admin").createAdminClient>;
  /** Count a Claude call made inside a tool towards the run's cost and budget. */
  recordUsage: (model: string, usage: Anthropic.Messages.Usage) => void;
};

export type ToolHandler = (
  input: Record<string, unknown>,
  ctx: AgentContext,
) => Promise<{ ok: true; result: unknown } | { ok: false; error: string }>;

export type ToolDef = {
  name: string;
  description: string;
  input_schema: Anthropic.Messages.Tool.InputSchema;
  handler: ToolHandler;
};

export type RunStepRecord = {
  role: "assistant" | "tool_result" | "user";
  message: Anthropic.Messages.MessageParam;
};
