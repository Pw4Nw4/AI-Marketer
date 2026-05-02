import { env } from "@/lib/env";
import { retry } from "@/lib/utils/retry";

export type SearchHit = {
  title: string;
  link: string;
  snippet: string;
};

export async function search(query: string, num = 10): Promise<SearchHit[]> {
  if (env.SERPER_API_KEY) return serper(query, num);
  if (env.TAVILY_API_KEY) return tavily(query, num);
  throw new Error("No search provider configured. Set SERPER_API_KEY or TAVILY_API_KEY.");
}

async function serper(query: string, num: number): Promise<SearchHit[]> {
  return retry(async () => {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "X-API-KEY": env.SERPER_API_KEY!,
        "content-type": "application/json",
      },
      body: JSON.stringify({ q: query, num }),
    });
    if (!res.ok) throw new Error(`serper ${res.status}`);
    const json = (await res.json()) as { organic?: Array<{ title: string; link: string; snippet: string }> };
    return (json.organic ?? []).slice(0, num).map((o) => ({
      title: o.title,
      link: o.link,
      snippet: o.snippet,
    }));
  });
}

async function tavily(query: string, num: number): Promise<SearchHit[]> {
  return retry(async () => {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: env.TAVILY_API_KEY,
        query,
        max_results: num,
      }),
    });
    if (!res.ok) throw new Error(`tavily ${res.status}`);
    const json = (await res.json()) as {
      results?: Array<{ title: string; url: string; content: string }>;
    };
    return (json.results ?? []).slice(0, num).map((r) => ({
      title: r.title,
      link: r.url,
      snippet: r.content,
    }));
  });
}
