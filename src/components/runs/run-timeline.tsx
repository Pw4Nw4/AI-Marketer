import { Wrench } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Step = {
  id: string;
  step_number: number;
  role: string;
  tool_name: string | null;
  tool_input: Record<string, unknown> | null;
  tool_output: Record<string, unknown> | null;
  message: { content?: Array<{ type: string; text?: string }> } | null;
  latency_ms: number | null;
};

export function RunTimeline({ steps }: { steps: Step[] }) {
  if (steps.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 px-6 py-12 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <Wrench className="h-5 w-5" />
          </span>
          <p className="font-display text-base font-semibold text-ink">Waiting for first step…</p>
          <p className="text-sm text-muted-foreground">Steps appear here as the agent works.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-5 sm:p-6">
        {steps.map((s, index) => (
          <div key={s.id} className="relative flex gap-3.5 sm:gap-4">
            <div className="flex flex-col items-center">
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-bold ${
                  s.role === "assistant"
                    ? "bg-primary text-white"
                    : s.role === "tool_result"
                      ? "bg-ink text-white"
                      : "bg-secondary text-muted-foreground"
                }`}
              >
                {s.step_number}
              </span>
              {index < steps.length - 1 && <span className="my-1 w-px flex-1 bg-border" aria-hidden="true" />}
            </div>

            <div className={`min-w-0 flex-1 rounded-2xl border border-border/70 bg-surface p-4 ${index < steps.length - 1 ? "mb-4" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={s.role === "assistant" ? "default" : "outline"}>{s.role.replace(/_/g, " ")}</Badge>
                  {s.tool_name && <Badge variant="success">{s.tool_name}</Badge>}
                </div>
                {s.latency_ms != null && (
                  <span className="text-xs tabular-nums text-muted-foreground">{s.latency_ms} ms</span>
                )}
              </div>

              {s.role === "assistant" && (
                <div className="mt-3">
                  <AssistantText content={s.message?.content ?? []} />
                </div>
              )}

              {s.role === "tool_result" && (
                <details className="group mt-3">
                  <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-border/80 bg-white px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
                    Tool result
                    <span aria-hidden="true" className="transition-transform group-open:rotate-180">
                      ▾
                    </span>
                  </summary>
                  <pre className="code-block mt-2 max-h-64 overflow-auto">{JSON.stringify(s.tool_output ?? {}, null, 2)}</pre>
                </details>
              )}

              {s.tool_input && (
                <details className="group mt-2">
                  <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-border/80 bg-white px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
                    Tool input
                    <span aria-hidden="true" className="transition-transform group-open:rotate-180">
                      ▾
                    </span>
                  </summary>
                  <pre className="code-block mt-2 max-h-64 overflow-auto">{JSON.stringify(s.tool_input, null, 2)}</pre>
                </details>
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function AssistantText({ content }: { content: Array<{ type: string; text?: string }> }) {
  const text = content
    .filter((b) => b.type === "text" && b.text)
    .map((b) => b.text)
    .join("\n");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tools = content.filter((b) => b.type === "tool_use") as any[];
  return (
    <div>
      {text && <p className="whitespace-pre-wrap text-sm leading-6 text-foreground/85">{text}</p>}
      {tools.length > 0 && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">
          <Wrench className="h-3 w-3" />
          Calling {tools.map((t) => t.name).join(", ")}
        </p>
      )}
    </div>
  );
}
