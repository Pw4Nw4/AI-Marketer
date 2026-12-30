import type Anthropic from "@anthropic-ai/sdk";
import { getAnthropic, cachedSystem, MODELS, addUsage, estimateCost, type Usage } from "@/lib/anthropic";
import { createAdminClient } from "@/lib/supabase/admin";
import { AGENT_MASTER_SYSTEM } from "@/lib/prompts/system/agent-master";
import { renderBusinessContext } from "@/lib/prompts/render";
import type { Json, TablesInsert, Tables } from "@/lib/supabase/types";
import { getTool, toolSchemas } from "./tools-registry";
import type { AgentContext } from "./types";

const PASS_BUDGET_MS = 45_000;
const LEASE_MS = 5 * 60_000;
const MAX_TOKENS = 4096;
const DEFAULT_GOAL = "Find high-fit leads and draft personalized first-touch emails.";
const DEFAULT_DAILY_BUDGET_USD = 5;

export type StepOutcome =
  | "complete"
  | "yielded" // out of wall-clock time; call again to continue
  | "max_steps"
  | "budget_reached"
  | "failed"
  | "not_claimed"; // finished already, or another tick is advancing it

type Db = ReturnType<typeof createAdminClient>;
type Message = Anthropic.Messages.MessageParam;

/**
 * Advance an agent run until it finishes or this pass runs out of wall-clock time.
 * Every message is saved to agent_run_steps as it happens, so an interrupted run
 * resumes from its last saved step.
 */
export async function advanceRun(runId: string): Promise<StepOutcome> {
  const supabase = createAdminClient();

  // Claim the run, so overlapping ticks can't both advance it.
  const { data: run, error } = await supabase
    .from("agent_runs")
    .update({ status: "running", locked_until: leaseUntil() })
    .eq("id", runId)
    .in("status", ["scheduled", "running"])
    .or(`locked_until.is.null,locked_until.lt.${new Date().toISOString()}`)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(`claim run ${runId}: ${error.message}`);
  if (!run) return "not_claimed";

  try {
    return await advanceClaimedRun(supabase, run);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await updateRun(supabase, runId, {
      status: "failed",
      stop_reason: "error",
      ended_at: new Date().toISOString(),
      error: { message },
    });
    return "failed";
  } finally {
    await updateRun(supabase, runId, { locked_until: null });
  }
}

async function advanceClaimedRun(supabase: Db, run: Tables<"agent_runs">): Promise<StepOutcome> {
  const start = Date.now();
  const runId = run.id;
  const businessId = run.business_id;
  if (!run.started_at) await updateRun(supabase, runId, { started_at: new Date().toISOString() });

  const { data: business, error: businessErr } = await supabase
    .from("businesses")
    .select("*")
    .eq("id", businessId)
    .single();
  if (businessErr) throw new Error(`load business: ${businessErr.message}`);
  const { data: icp } = await supabase
    .from("icp_profiles")
    .select("*")
    .eq("business_id", businessId)
    .eq("is_active", true)
    .maybeSingle();
  const businessCtxText = renderBusinessContext(business, icp);

  const budget = business.daily_agent_budget_usd ?? DEFAULT_DAILY_BUDGET_USD;
  const spentByOtherRuns = await recentSpend(supabase, businessId, runId);

  const { data: priorSteps, error: stepsErr } = await supabase
    .from("agent_run_steps")
    .select("role, message, step_number")
    .eq("run_id", runId)
    .order("step_number", { ascending: true });
  if (stepsErr) throw new Error(`load steps: ${stepsErr.message}`);

  const messages = replay(run.goal ?? DEFAULT_GOAL, priorSteps);
  let stepNumber = priorSteps.at(-1)?.step_number ?? 0;
  let turns = priorSteps.filter((s) => s.role === "assistant").length;
  let cost = Number(run.cost_usd);
  let usage: Usage = {
    input_tokens: run.total_input_tokens,
    output_tokens: run.total_output_tokens,
    cache_creation_input_tokens: run.total_cache_write_tokens,
    cache_read_input_tokens: run.total_cache_read_tokens,
  };

  // Tools call Claude too (scoring, copywriting), so they report through this as well.
  const recordUsage: AgentContext["recordUsage"] = (model, u) => {
    usage = addUsage(usage, u);
    cost += estimateCost(model, u);
  };
  const ctx: AgentContext = { runId, businessId, supabase, recordUsage };

  const saveStep = async (step: Omit<TablesInsert<"agent_run_steps">, "run_id" | "step_number">) => {
    stepNumber += 1;
    const { error } = await supabase
      .from("agent_run_steps")
      .insert({ ...step, run_id: runId, step_number: stepNumber });
    if (error) throw new Error(`save step ${stepNumber}: ${error.message}`);
  };
  const saveProgress = () =>
    updateRun(supabase, runId, {
      step_count: stepNumber,
      total_input_tokens: usage.input_tokens,
      total_output_tokens: usage.output_tokens,
      total_cache_read_tokens: usage.cache_read_input_tokens,
      total_cache_write_tokens: usage.cache_creation_input_tokens,
      cost_usd: Math.round(cost * 10_000) / 10_000,
      locked_until: leaseUntil(),
    });
  const finish = async (stopReason: string) => {
    await saveProgress();
    await updateRun(supabase, runId, {
      status: "complete",
      stop_reason: stopReason,
      ended_at: new Date().toISOString(),
    });
  };

  // A pass that died between a tool call and its result leaves the call unanswered,
  // which the API rejects. Answer it with an error so the agent can decide to retry.
  for (const call of unansweredToolCalls(messages)) {
    const block = toolResult(call.id, { ok: false, error: "interrupted before finishing; retry if needed" });
    appendToolResults(messages, [block]);
    await saveStep({
      role: "tool_result",
      message: { role: "user", content: [block] } as unknown as Json,
      tool_name: call.name,
      tool_input: call.input as Json,
      tool_output: { error: "interrupted" },
    });
  }
  if (messages.at(-1)?.role === "assistant") {
    // The final answer was saved, but the pass died before marking the run complete.
    await finish("end_turn");
    return "complete";
  }

  while (true) {
    if (spentByOtherRuns + cost >= budget) {
      await finish("budget_reached");
      return "budget_reached";
    }
    if (turns >= run.max_steps) {
      await finish("max_steps");
      return "max_steps";
    }
    if (Date.now() - start > PASS_BUDGET_MS) return "yielded";

    const callStart = Date.now();
    const response = await getAnthropic().messages.create(
      {
        model: MODELS.primary,
        max_tokens: MAX_TOKENS,
        system: [cachedSystem(AGENT_MASTER_SYSTEM), cachedSystem(businessCtxText)],
        tools: toolSchemas(),
        messages: withCacheBreakpoint(messages),
      },
      { timeout: 120_000, maxRetries: 1 },
    );
    turns += 1;
    recordUsage(MODELS.primary, response.usage);

    const assistantMsg: Message = { role: "assistant", content: response.content };
    messages.push(assistantMsg);
    await saveStep({
      role: "assistant",
      message: assistantMsg as unknown as Json,
      latency_ms: Date.now() - callStart,
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
      cache_read_tokens: response.usage.cache_read_input_tokens ?? 0,
      cache_creation_tokens: response.usage.cache_creation_input_tokens ?? 0,
    });

    if (response.stop_reason !== "tool_use") {
      await finish(response.stop_reason ?? "unknown");
      return "complete";
    }

    const results: Anthropic.Messages.ToolResultBlockParam[] = [];
    for (const call of response.content) {
      if (call.type !== "tool_use") continue;
      const toolStart = Date.now();
      const outcome = await runTool(call, ctx);
      const block = toolResult(call.id, outcome);
      results.push(block);
      await saveStep({
        role: "tool_result",
        message: { role: "user", content: [block] } as unknown as Json,
        tool_name: call.name,
        tool_input: call.input as Json,
        tool_output: (outcome.ok ? outcome.result : { error: outcome.error }) as Json,
        latency_ms: Date.now() - toolStart,
      });
    }
    appendToolResults(messages, results);
    await saveProgress();
  }
}

type ToolOutcome = { ok: true; result: unknown } | { ok: false; error: string };

async function runTool(call: Anthropic.Messages.ToolUseBlock, ctx: AgentContext): Promise<ToolOutcome> {
  const tool = getTool(call.name);
  if (!tool) return { ok: false, error: `unknown_tool:${call.name}` };
  try {
    return await tool.handler(call.input as Record<string, unknown>, ctx);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function toolResult(id: string, outcome: ToolOutcome): Anthropic.Messages.ToolResultBlockParam {
  return {
    type: "tool_result",
    tool_use_id: id,
    content: JSON.stringify(outcome.ok ? outcome.result : { error: outcome.error }).slice(0, 8000),
    is_error: !outcome.ok,
  };
}

/** Rebuild the conversation. The goal is always the first user message. */
function replay(goal: string, steps: { role: string; message: Json }[]): Message[] {
  const messages: Message[] = [{ role: "user", content: goal }];
  for (const s of steps) {
    const m = s.message as unknown as Message;
    if (s.role === "tool_result") {
      appendToolResults(messages, m.content as Anthropic.Messages.ToolResultBlockParam[]);
    } else {
      messages.push(m);
    }
  }
  return messages;
}

/** All results for one assistant turn must share the single user message after it. */
function appendToolResults(messages: Message[], blocks: Anthropic.Messages.ToolResultBlockParam[]) {
  const last = messages.at(-1);
  if (last?.role === "user" && Array.isArray(last.content)) last.content.push(...blocks);
  else messages.push({ role: "user", content: [...blocks] });
}

function unansweredToolCalls(messages: Message[]): Anthropic.Messages.ToolUseBlockParam[] {
  const i = messages.findLastIndex((m) => m.role === "assistant");
  const calls = messages[i]?.content;
  if (!Array.isArray(calls)) return [];
  const results = messages[i + 1]?.content;
  const answered = new Set(
    Array.isArray(results) ? results.map((b) => (b.type === "tool_result" ? b.tool_use_id : "")) : [],
  );
  return calls.filter(
    (b): b is Anthropic.Messages.ToolUseBlockParam => b.type === "tool_use" && !answered.has(b.id),
  );
}

/** Cache the conversation so far; each turn then pays full price only for what's new. */
function withCacheBreakpoint(messages: Message[]): Message[] {
  const last = messages[messages.length - 1];
  const blocks =
    typeof last.content === "string" ? [{ type: "text" as const, text: last.content }] : last.content;
  const content = blocks.map((b, i) =>
    i === blocks.length - 1 ? { ...b, cache_control: { type: "ephemeral" as const } } : b,
  ) as Anthropic.Messages.ContentBlockParam[];
  return [...messages.slice(0, -1), { ...last, content }];
}

/** What this business's other runs cost over the last 24 hours. */
async function recentSpend(supabase: Db, businessId: string, exceptRunId: string): Promise<number> {
  const { data, error } = await supabase
    .from("agent_runs")
    .select("cost_usd")
    .eq("business_id", businessId)
    .neq("id", exceptRunId)
    .gte("updated_at", new Date(Date.now() - 24 * 60 * 60_000).toISOString());
  if (error) throw new Error(`load spend: ${error.message}`);
  return data.reduce((sum, r) => sum + Number(r.cost_usd), 0);
}

function leaseUntil() {
  return new Date(Date.now() + LEASE_MS).toISOString();
}

async function updateRun(
  supabase: Db,
  runId: string,
  patch: Partial<TablesInsert<"agent_runs">>,
) {
  const { error } = await supabase.from("agent_runs").update(patch).eq("id", runId);
  if (error) throw new Error(`update run ${runId}: ${error.message}`);
}
