import type Anthropic from "@anthropic-ai/sdk";
import { getAnthropic, cachedSystem, MODELS, addUsage, emptyUsage, estimateCost } from "@/lib/anthropic";
import { createAdminClient } from "@/lib/supabase/admin";
import { AGENT_MASTER_SYSTEM } from "@/lib/prompts/system/agent-master";
import { renderBusinessContext } from "@/lib/prompts/render";
import { getTool, toolSchemas } from "./tools-registry";
import type { AgentContext } from "./types";

const STEP_BUDGET_MS = 45_000;
const MAX_TOKENS = 4096;

type StepOutcome = "continue" | "complete" | "budget_exhausted" | "max_steps" | "failed";

/**
 * Advance an agent run by one or more steps, up to a wall-clock budget.
 * Returns when stop_reason='end_turn', max_steps reached, or the budget is exhausted.
 * Always checkpoints state to agent_run_steps before returning.
 */
export async function advanceRun(runId: string): Promise<StepOutcome> {
  const supabase = createAdminClient();
  const start = Date.now();

  const { data: run, error: runErr } = await supabase
    .from("agent_runs")
    .select("*")
    .eq("id", runId)
    .single();
  if (runErr || !run) throw new Error(`run not found: ${runId}`);
  if (run.status === "complete" || run.status === "failed" || run.status === "cancelled") {
    return "complete";
  }

  // Mark running.
  if (run.status === "scheduled") {
    await supabase
      .from("agent_runs")
      .update({ status: "running", started_at: new Date().toISOString() })
      .eq("id", runId);
  }

  const ctx: AgentContext = {
    runId,
    businessId: run.business_id as string,
    supabase,
  };

  // Build cached system blocks
  const { data: business } = await supabase
    .from("businesses")
    .select("*")
    .eq("id", ctx.businessId)
    .single();

  // Enforce the per-business daily agent budget across all runs.
  const dailyBudgetUsd = Math.max(0, Number((business as any)?.daily_agent_budget_usd ?? 5));
  const budgetSince = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: recentRuns } = await supabase
    .from("agent_runs")
    .select("id, cost_usd")
    .eq("business_id", ctx.businessId)
    .gte("created_at", budgetSince);
  const otherSpendToday = ((recentRuns ?? []) as Array<{ id: string; cost_usd: unknown }>)
    .filter((r) => r.id !== runId)
    .reduce((sum, r) => sum + Number(r.cost_usd ?? 0), 0);

  const { data: icp } = await supabase
    .from("icp_profiles")
    .select("*")
    .eq("business_id", ctx.businessId)
    .eq("is_active", true)
    .maybeSingle();
  const businessCtxText = renderBusinessContext(business as any, icp as any);

  // Replay history into messages[]. Coalesce consecutive tool_result rows
  // into one user message — Anthropic requires that all tool_results from a
  // single assistant turn live in one user message immediately after it.
  const { data: priorSteps } = await supabase
    .from("agent_run_steps")
    .select("role, message, step_number")
    .eq("run_id", runId)
    .order("step_number", { ascending: true });

  const messages: Anthropic.Messages.MessageParam[] = [];
  for (const s of priorSteps ?? []) {
    const m = s.message as Anthropic.Messages.MessageParam;
    if (s.role === "tool_result") {
      const last = messages[messages.length - 1];
      const blocks = Array.isArray(m.content) ? m.content : [];
      if (
        last &&
        last.role === "user" &&
        Array.isArray(last.content) &&
        last.content.every((b: any) => b?.type === "tool_result")
      ) {
        (last.content as any[]).push(...blocks);
      } else {
        messages.push({ role: "user", content: [...blocks] as any });
      }
    } else {
      messages.push(m);
    }
  }

  if (messages.length === 0) {
    messages.push({
      role: "user",
      content: (run.goal as string) ?? "Find high-fit leads and draft personalized first-touch emails.",
    });
  }

  let stepNumber = (run.step_count as number) ?? 0;
  let totalUsage = emptyUsage();
  let totalCost = Number(run.cost_usd ?? 0);

  while (true) {
    if (Date.now() - start > STEP_BUDGET_MS) {
      // Persist accumulated counters and yield.
      await persistRunCounters(supabase, runId, stepNumber, totalUsage, totalCost);
      return "budget_exhausted";
    }
    if (stepNumber >= (run.max_steps as number)) {
      await markComplete(supabase, runId, "max_steps");
      return "max_steps";
    }
    if (otherSpendToday + totalCost >= dailyBudgetUsd) {
      await persistRunCounters(supabase, runId, stepNumber, totalUsage, totalCost);
      await markComplete(supabase, runId, "daily_budget_reached");
      return "complete";
    }

    const callStart = Date.now();
    let response: Anthropic.Messages.Message;
    try {
      response = await getAnthropic().messages.create({
        model: MODELS.primary,
        max_tokens: MAX_TOKENS,
        temperature: 0.4,
        system: [cachedSystem(AGENT_MASTER_SYSTEM), cachedSystem(businessCtxText)],
        tools: toolSchemas(),
        messages,
      });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      await supabase
        .from("agent_runs")
        .update({
          status: "failed",
          stop_reason: "error",
          ended_at: new Date().toISOString(),
          error: { message: errorMsg },
        })
        .eq("id", runId);
      return "failed";
    }
    const latency = Date.now() - callStart;

    stepNumber += 1;
    totalUsage = addUsage(totalUsage, response.usage);
    totalCost += estimateCost(MODELS.primary, {
      input_tokens: response.usage.input_tokens ?? 0,
      output_tokens: response.usage.output_tokens ?? 0,
      cache_creation_input_tokens: response.usage.cache_creation_input_tokens ?? 0,
      cache_read_input_tokens: response.usage.cache_read_input_tokens ?? 0,
    });

    // Persist assistant message
    const assistantMsg: Anthropic.Messages.MessageParam = {
      role: "assistant",
      content: response.content,
    };
    messages.push(assistantMsg);
    await supabase.from("agent_run_steps").insert({
      run_id: runId,
      step_number: stepNumber,
      role: "assistant",
      message: assistantMsg,
      latency_ms: latency,
      input_tokens: response.usage.input_tokens ?? 0,
      output_tokens: response.usage.output_tokens ?? 0,
      cache_read_tokens: response.usage.cache_read_input_tokens ?? 0,
      cache_creation_tokens: response.usage.cache_creation_input_tokens ?? 0,
    });

    if (response.stop_reason === "end_turn" || response.stop_reason === "stop_sequence") {
      await persistRunCounters(supabase, runId, stepNumber, totalUsage, totalCost);
      await markComplete(supabase, runId, "end_turn");
      return "complete";
    }

    if (response.stop_reason !== "tool_use") {
      // Unexpected stop reason. Log and end.
      await persistRunCounters(supabase, runId, stepNumber, totalUsage, totalCost);
      await markComplete(supabase, runId, response.stop_reason ?? "unknown");
      return "complete";
    }

    // Execute every tool_use block in the response.
    const toolUses = response.content.filter(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === "tool_use",
    );

    const toolResults: Anthropic.Messages.ToolResultBlockParam[] = [];
    for (const tu of toolUses) {
      const tool = getTool(tu.name);
      let outcome: { ok: true; result: unknown } | { ok: false; error: string };
      const callT0 = Date.now();
      if (!tool) {
        outcome = { ok: false, error: `unknown_tool:${tu.name}` };
      } else {
        try {
          outcome = await tool.handler(tu.input as Record<string, unknown>, ctx);
        } catch (err) {
          outcome = { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }
      const callDur = Date.now() - callT0;

      const trbContent = outcome.ok
        ? JSON.stringify(outcome.result).slice(0, 8000)
        : JSON.stringify({ error: outcome.error });
      const block: Anthropic.Messages.ToolResultBlockParam = {
        type: "tool_result",
        tool_use_id: tu.id,
        content: trbContent,
        is_error: !outcome.ok,
      };
      toolResults.push(block);

      stepNumber += 1;
      const toolResultMsg: Anthropic.Messages.MessageParam = {
        role: "user",
        content: [block],
      };
      await supabase.from("agent_run_steps").insert({
        run_id: runId,
        step_number: stepNumber,
        role: "tool_result",
        message: toolResultMsg,
        tool_name: tu.name,
        tool_input: tu.input as Record<string, unknown>,
        tool_output: outcome.ok ? (outcome.result as Record<string, unknown>) : { error: outcome.error },
        latency_ms: callDur,
      });
    }

    // Append a single user message containing all tool_result blocks.
    messages.push({ role: "user", content: toolResults });
  }
}

async function persistRunCounters(
  supabase: ReturnType<typeof createAdminClient>,
  runId: string,
  stepCount: number,
  usage: ReturnType<typeof emptyUsage>,
  cost: number,
) {
  await supabase
    .from("agent_runs")
    .update({
      step_count: stepCount,
      total_input_tokens: usage.input_tokens,
      total_output_tokens: usage.output_tokens,
      total_cache_read_tokens: usage.cache_read_input_tokens,
      total_cache_write_tokens: usage.cache_creation_input_tokens,
      cost_usd: Math.round(cost * 10000) / 10000,
    })
    .eq("id", runId);
}

async function markComplete(
  supabase: ReturnType<typeof createAdminClient>,
  runId: string,
  stopReason: string,
) {
  await supabase
    .from("agent_runs")
    .update({
      status: stopReason === "end_turn" ? "complete" : "complete",
      stop_reason: stopReason,
      ended_at: new Date().toISOString(),
    })
    .eq("id", runId);
}
