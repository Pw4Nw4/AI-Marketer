import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, History, Play, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import { humanize, runStatusTone } from "@/lib/ui/present";

export const metadata = { title: "Agent runs" };

export default async function RunsPage() {
  const { user, supabase } = await requireUser();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: runs } = await supabase
    .from("agent_runs")
    .select(
      "id, status, triggered_by, input, step_count, cost_usd, started_at, ended_at, stop_reason, created_at",
    )
    .eq("business_id", business.id)
    .order("created_at", { ascending: false })
    .limit(50);

  const rows = runs ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 lg:space-y-8">
      <PageHeader
        title="Agent runs"
        description="Every prospecting run, with its steps, cost, and stop reason."
        actions={
          <Badge variant="outline" className="bg-card px-3 py-1.5 text-xs">
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            {rows.length} {rows.length === 1 ? "run" : "runs"}
          </Badge>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="No runs yet"
          description="Start the agent from the dashboard. Every step, tool call, and cost will be recorded here."
          action={
            <Button asChild size="sm">
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            const label = runLabel(r);
            const isAutopilot = label === "Autopilot run";
            return (
              <Link
                key={r.id as string}
                href={`/runs/${r.id as string}`}
                className="group block rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-lift focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      aria-hidden="true"
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
                        isAutopilot ? "bg-coral-soft text-coral-ink" : "bg-accent text-accent-foreground"
                      }`}
                    >
                      {isAutopilot ? <Sparkles className="h-[19px] w-[19px]" /> : <Play className="h-[19px] w-[19px]" />}
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-display text-[18px] font-semibold tracking-[-0.025em] text-ink transition-colors group-hover:text-primary">
                        {label}
                      </h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {new Date(r.created_at as string).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      {r.step_count as number} steps · ${Number(r.cost_usd ?? 0).toFixed(4)}
                    </span>
                    <Badge variant={runStatusTone(r.status as string)}>{humanize(r.status as string)}</Badge>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="hidden h-4 w-4 text-muted-foreground/40 transition-colors group-hover:text-primary sm:block"
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function runLabel(run: Record<string, unknown>): string {
  const input = run.input;
  if (input && typeof input === "object" && (input as Record<string, unknown>).source === "autopilot") {
    return "Autopilot run";
  }
  return `${humanize((run.triggered_by as string) || "agent")} run`;
}
