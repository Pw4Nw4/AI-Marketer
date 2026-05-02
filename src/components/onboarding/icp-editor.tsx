"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkles } from "lucide-react";

type Icp = Record<string, any> | null;

export function IcpEditor({ businessId, initialIcp }: { businessId: string; initialIcp: Icp }) {
  const router = useRouter();
  const [icp, setIcp] = useState<Icp>(initialIcp);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/icp/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ business_id: businessId }),
    });
    const json = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(json.error ?? "Generation failed");
      return;
    }
    setIcp(json.icp);
  }

  function continueToPlan() {
    router.push("/onboarding/plan");
  }

  if (!icp) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
          <Sparkles className="h-10 w-10 text-muted-foreground" />
          <p className="max-w-md text-sm text-muted-foreground">
            Click below and Claude will analyze your business and produce a high-fidelity Ideal Customer Profile in ~10 seconds.
          </p>
          <Button onClick={generate} disabled={loading} size="lg">
            {loading ? "Thinking…" : "Generate ICP with Claude"}
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{icp.persona_name ?? "Persona"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <Section title="Firmographics" data={icp.firmographics} />
          <Section title="Psychographics" data={icp.psychographics} />
          <Section title="Disqualifiers" data={icp.disqualifiers} />
          {icp.search_keywords && (
            <div>
              <h4 className="mb-1 font-medium">Search keywords</h4>
              <div className="flex flex-wrap gap-1">
                {(icp.search_keywords as string[]).map((k) => (
                  <span key={k} className="rounded-full bg-secondary px-2 py-1 text-xs">
                    {k}
                  </span>
                ))}
              </div>
            </div>
          )}
          {icp.target_titles && (
            <div>
              <h4 className="mb-1 font-medium">Target titles</h4>
              <div className="flex flex-wrap gap-1">
                {(icp.target_titles as string[]).map((t) => (
                  <span key={t} className="rounded-full bg-secondary px-2 py-1 text-xs">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      <div className="flex gap-3">
        <Button variant="outline" onClick={generate} disabled={loading}>
          {loading ? "Regenerating…" : "Regenerate"}
        </Button>
        <Button onClick={continueToPlan}>Continue to plan →</Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

function Section({ title, data }: { title: string; data: unknown }) {
  if (!data || (typeof data === "object" && Object.keys(data as object).length === 0)) return null;
  return (
    <div>
      <h4 className="mb-1 font-medium">{title}</h4>
      <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
        {JSON.stringify(data, null, 2)}
      </pre>
    </div>
  );
}
