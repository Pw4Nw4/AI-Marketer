import type { ToolDef } from "@/lib/agent/types";
import { search } from "@/lib/search/serper";

export const webSearchTool: ToolDef = {
  name: "web_search",
  description:
    "Run a web search and return ranked results (title, url, snippet). Use targeted queries derived from the ICP's search_keywords and target_titles. Prefer queries that include a buyer title plus a firmographic signal.",
  input_schema: {
    type: "object",
    properties: {
      query: { type: "string", description: "The search query." },
      num_results: { type: "integer", minimum: 1, maximum: 20, default: 10 },
    },
    required: ["query"],
  },
  async handler(input) {
    const q = String(input.query ?? "").trim();
    const n = typeof input.num_results === "number" ? input.num_results : 10;
    if (!q) return { ok: false, error: "query is required" };
    try {
      const hits = await search(q, n);
      return { ok: true, result: { query: q, hits } };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
};
