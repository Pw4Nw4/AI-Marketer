"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { AlertCircle, CheckCircle2, FileText, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
    setError(null);
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("marketing_plans")
      .update({ status: "active" })
      .eq("id", plan.id);
    setLoading(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  if (!plan) {
    return (
      <Card className="overflow-hidden">
        <div className="pointer-events-none h-2 bg-[linear-gradient(90deg,hsl(var(--primary)),#FF6B4A)]" />
        <CardContent className="flex flex-col items-center gap-4 px-6 py-14 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <FileText className="h-7 w-7" />
          </span>
          <div>
            <h2 className="font-display text-[24px] font-semibold tracking-[-0.03em] text-ink">
              Turn your ICP into a plan
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
              We&apos;ll generate a 12-week plan grounded in your ICP: channels, content pillars,
              weekly calendar, and a budget estimate.
            </p>
          </div>
          <Button onClick={generate} disabled={loading} size="lg">
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
            {loading ? "Building plan…" : "Generate marketing plan"}
          </Button>
          {error && (
            <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-foreground">
              <FileText className="h-4 w-4" />
            </span>
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">12-week marketing plan</h2>
          </div>
          <Badge variant="secondary">Version {plan.version ?? 1}</Badge>
        </div>
        <CardContent className="p-5 sm:p-7">
          {plan.markdown ? (
            <div className="rich-text">
              <ReactMarkdown>{plan.markdown as string}</ReactMarkdown>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No content.</p>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="outline" onClick={generate} disabled={loading}>
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          {loading ? "Regenerating…" : "Regenerate"}
        </Button>
        <Button onClick={activate} disabled={loading} size="lg">
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
          Approve &amp; activate plan
        </Button>
      </div>
      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
