import { notFound, redirect } from "next/navigation";
import { Coins, Database, Flag, ListTree } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import { AutoRefresh } from "@/components/runs/auto-refresh";
import { RunTimeline } from "@/components/runs/run-timeline";
import { humanize, runStatusTone } from "@/lib/ui/present";

export const metadata = { title: "Agent run" };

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
      {(run.status === "scheduled" || run.status === "running") && <AutoRefresh />}
      <PageHeader
        backHref="/runs"
        backLabel="Agent runs"
        title="Agent run"
        description={run.goal as string}
        actions={
          <Badge variant={runStatusTone(run.status as string)} className="px-3 py-1.5 text-xs">
            {humanize(run.status as string)}
          </Badge>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={ListTree} tone="bg-accent text-accent-foreground" label="Steps" value={String(run.step_count ?? 0)} />
        <Stat icon={Coins} tone="bg-success/10 text-success" label="Cost" value={`$${Number(run.cost_usd ?? 0).toFixed(4)}`} />
        <Stat icon={Flag} tone="bg-coral-soft text-coral-ink" label="Stop reason" value={String(run.stop_reason ?? "—")} />
        <Stat icon={Database} tone="bg-iris-soft text-iris" label="Cache reads" value={String(run.total_cache_read_tokens ?? 0)} />
      </div>

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <RunTimeline steps={(steps ?? []) as any} />
    </div>
  );
}

function Stat({
  icon: Icon,
  tone,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-card">
      <span aria-hidden="true" className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}>
        <Icon className="h-[17px] w-[17px]" />
      </span>
      <p className="mt-3 text-[11px] font-semibold text-muted-foreground">{label}</p>
      <p className="mt-0.5 break-words font-display text-[19px] font-semibold leading-tight tracking-[-0.02em] text-ink">
        {value}
      </p>
    </div>
  );
}
