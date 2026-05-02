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
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Waiting for first step…
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-2">
      {steps.map((s) => (
        <Card key={s.id}>
          <CardContent className="space-y-2 p-4 text-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">#{s.step_number}</Badge>
                <Badge variant={s.role === "assistant" ? "default" : "outline"}>{s.role}</Badge>
                {s.tool_name && <Badge variant="success">{s.tool_name}</Badge>}
              </div>
              {s.latency_ms != null && (
                <span className="text-xs text-muted-foreground">{s.latency_ms} ms</span>
              )}
            </div>
            {s.role === "assistant" && (
              <AssistantText content={s.message?.content ?? []} />
            )}
            {s.role === "tool_result" && (
              <details>
                <summary className="cursor-pointer text-xs text-muted-foreground">
                  tool result
                </summary>
                <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs">
                  {JSON.stringify(s.tool_output ?? {}, null, 2)}
                </pre>
              </details>
            )}
            {s.tool_input && (
              <details>
                <summary className="cursor-pointer text-xs text-muted-foreground">
                  tool input
                </summary>
                <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs">
                  {JSON.stringify(s.tool_input, null, 2)}
                </pre>
              </details>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function AssistantText({ content }: { content: Array<{ type: string; text?: string }> }) {
  const text = content
    .filter((b) => b.type === "text" && b.text)
    .map((b) => b.text)
    .join("\n");
  const tools = content.filter((b) => b.type === "tool_use");
  return (
    <div>
      {text && <p className="whitespace-pre-wrap text-sm">{text}</p>}
      {tools.length > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">
          → calling {tools.map((t: any) => t.name).join(", ")}
        </p>
      )}
    </div>
  );
}
