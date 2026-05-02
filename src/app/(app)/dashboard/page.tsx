import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";
import { StartAgentButton } from "@/components/runs/start-agent-button";

export default async function Dashboard() {
  const { user, supabase } = await requireUser();

  const { data: business } = await supabase
    .from("businesses")
    .select("id, name")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!business) redirect("/onboarding");

  const [{ count: leadCount }, { count: draftCount }, { count: runCount }, { data: latestRun }] =
    await Promise.all([
      supabase.from("leads").select("*", { count: "exact", head: true }).eq("business_id", business.id),
      supabase
        .from("email_drafts")
        .select("*", { count: "exact", head: true })
        .eq("business_id", business.id)
        .eq("status", "pending_approval"),
      supabase
        .from("agent_runs")
        .select("*", { count: "exact", head: true })
        .eq("business_id", business.id),
      supabase
        .from("agent_runs")
        .select("id, status, started_at, ended_at, step_count, cost_usd")
        .eq("business_id", business.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{business.name}</h1>
          <p className="text-sm text-muted-foreground">Your autonomous marketer&apos;s workspace.</p>
        </div>
        <StartAgentButton businessId={business.id} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard label="Leads" value={leadCount ?? 0} href="/leads" />
        <StatCard label="Drafts pending approval" value={draftCount ?? 0} href="/drafts" />
        <StatCard label="Agent runs" value={runCount ?? 0} href="/runs" />
      </div>

      {latestRun && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Latest agent run</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Status: <span className="font-medium text-foreground">{latestRun.status as string}</span>{" "}
            · {latestRun.step_count as number} steps · $
            {Number(latestRun.cost_usd ?? 0).toFixed(4)}
            <div className="mt-3">
              <Button asChild variant="outline" size="sm">
                <Link href={`/runs/${latestRun.id as string}`}>View run</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function StatCard({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link href={href}>
      <Card className="transition-colors hover:bg-accent/50">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold">{value}</div>
        </CardContent>
      </Card>
    </Link>
  );
}
