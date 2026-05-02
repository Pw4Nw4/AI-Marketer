"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/browser";

type Plan = Record<string, any> | null;

export function PlanViewer({ businessId, initialPlan }: { businessId: string; initialPlan: Plan }) {
  const router = useRouter();
  const [plan, setPlan] = useState<Plan>(initialPlan);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/plan/generate", {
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
    setPlan(json.plan);
  }

  async function activate() {
    if (!plan) return;
    setLoading(true);
    const supabase = createClient();
    await supabase.from("marketing_plans").update({ status: "active" }).eq("id", plan.id);
    setLoading(false);
    router.push("/dashboard");
    router.refresh();
  }

  if (!plan) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
          <p className="max-w-md text-sm text-muted-foreground">
            We&apos;ll generate a 12-week plan grounded in your ICP — channels, content pillars,
            weekly calendar, and a budget estimate.
          </p>
          <Button onClick={generate} disabled={loading} size="lg">
            {loading ? "Building plan…" : "Generate marketing plan"}
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="prose prose-sm max-w-none p-6 dark:prose-invert">
          {plan.markdown ? <ReactMarkdown>{plan.markdown as string}</ReactMarkdown> : <p>No content.</p>}
        </CardContent>
      </Card>
      <div className="flex gap-3">
        <Button variant="outline" onClick={generate} disabled={loading}>
          {loading ? "Regenerating…" : "Regenerate"}
        </Button>
        <Button onClick={activate} disabled={loading}>
          Approve &amp; activate plan
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
