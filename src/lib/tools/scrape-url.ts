import type { ToolDef } from "@/lib/agent/types";
import { scrape } from "@/lib/scrape/readable";

export const scrapeUrlTool: ToolDef = {
  name: "scrape_url",
  description:
    "Fetch a URL and return its readable text. Use to verify a search hit or extract evidence about a prospect. Do not pass linkedin.com URLs — those are blocked.",
  input_schema: {
    type: "object",
    properties: {
      url: { type: "string", description: "Absolute URL to fetch." },
    },
    required: ["url"],
  },
  async handler(input) {
    const url = String(input.url ?? "").trim();
    if (!url) return { ok: false, error: "url is required" };
    try {
      const r = await scrape(url);
      return { ok: true, result: r };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  },
};
