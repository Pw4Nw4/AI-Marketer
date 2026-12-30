import type Anthropic from "@anthropic-ai/sdk";
import type { ToolDef } from "./types";
import { webSearchTool } from "@/lib/tools/web-search";
import { scrapeUrlTool } from "@/lib/tools/scrape-url";
import { saveLeadTool } from "@/lib/tools/save-lead";
import { scoreLeadFitTool } from "@/lib/tools/score-lead-fit";
import { draftEmailTool } from "@/lib/tools/draft-email";
import { updateIcpTool } from "@/lib/tools/update-icp";

// queue_email is left out while email sending is off: there is nothing to schedule.
export const TOOLS: ToolDef[] = [
  webSearchTool,
  scrapeUrlTool,
  saveLeadTool,
  scoreLeadFitTool,
  draftEmailTool,
  updateIcpTool,
];

const BY_NAME = new Map(TOOLS.map((t) => [t.name, t] as const));

/** Schemas in the shape Anthropic expects for tool use. */
export function toolSchemas(): Anthropic.Messages.Tool[] {
  return TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.input_schema,
  }));
}

export function getTool(name: string): ToolDef | undefined {
  return BY_NAME.get(name);
}
