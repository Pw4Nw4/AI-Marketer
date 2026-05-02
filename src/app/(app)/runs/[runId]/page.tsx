import { notFound, redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/require-user";
import { RunTimeline } from "@/components/runs/run-timeline";

export default async function RunDetail({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const { user, supabase } = await requireUser();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: run } = await supabase
    .from("agent_runs")
    .select("*")
    .eq("id", runId)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!run) notFound();

  const { data: steps } = await supabase
    .from("agent_run_steps")
    .select("*")
    .eq("run_id", runId)
    .order("step_number", { ascending: true });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Agent run</h1>
          <p className="text-sm text-muted-foreground">{run.goal as string}</p>
        </div>
        <Badge variant="outline">{run.status as string}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Stats</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <Stat label="Steps" value={String(run.step_count ?? 0)} />
          <Stat label="Cost" value={`$${Number(run.cost_usd ?? 0).toFixed(4)}`} />
          <Stat label="Stop reason" value={String(run.stop_reason ?? "—")} />
          <Stat
            label="Cache reads"
            value={String(run.total_cache_read_tokens ?? 0)}
          />
        </CardContent>
      </Card>

      <RunTimeline steps={(steps ?? []) as any} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-base font-medium">{value}</div>
    </div>
  );
}
