import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";
import { retry } from "@/lib/utils/retry";

export type ScrapeResult = {
  url: string;
  title: string | null;
  text: string;
  excerpt: string | null;
  byline: string | null;
};

const BLOCKED_HOSTS = new Set(["linkedin.com", "www.linkedin.com", "facebook.com", "www.facebook.com"]);

export async function scrape(url: string): Promise<ScrapeResult> {
  const u = new URL(url);
  if (BLOCKED_HOSTS.has(u.hostname)) {
    throw new Error(`Blocked host: ${u.hostname}. Use search snippets instead.`);
  }
  return retry(async () => {
    const res = await fetch(url, {
      headers: {
        "user-agent": "AI-Marketer/0.1 (+https://github.com/Pw4Nw4/ai-marketer)",
        accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`scrape ${res.status} ${url}`);
    const html = await res.text();
    const dom = new JSDOM(html, { url });
    const reader = new Readability(dom.window.document);
    const article = reader.parse();
    const text = (article?.textContent ?? "").trim().slice(0, 8000);
    return {
      url,
      title: article?.title ?? null,
      text,
      excerpt: article?.excerpt ?? null,
      byline: article?.byline ?? null,
    };
  });
}
