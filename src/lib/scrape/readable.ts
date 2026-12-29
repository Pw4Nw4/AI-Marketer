import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";
import { fetchPublicPage } from "@/lib/scrape/public-fetch";
import { retry } from "@/lib/utils/retry";

export type ScrapeResult = {
  url: string;
  title: string | null;
  text: string;
  excerpt: string | null;
  byline: string | null;
};

const BLOCKED_HOSTS = new Set(["linkedin.com", "www.linkedin.com", "facebook.com", "www.facebook.com"]);

function assertNotBlocked(url: URL) {
  if (BLOCKED_HOSTS.has(url.hostname)) {
    throw new Error(`Blocked host: ${url.hostname}. Use search snippets instead.`);
  }
}

export async function scrape(url: string): Promise<ScrapeResult> {
  assertNotBlocked(new URL(url));
  return retry(async () => {
    const page = await fetchPublicPage(
      url,
      {
        "user-agent": "F09Reach/0.2 (+https://github.com/Pw4Nw4/AI-Marketer)",
        accept: "text/html,application/xhtml+xml",
      },
      assertNotBlocked,
    );
    const dom = new JSDOM(page.html, { url: page.url });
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
