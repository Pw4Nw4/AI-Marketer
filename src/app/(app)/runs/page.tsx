import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/require-user";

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
      "id, status, triggered_by, step_count, cost_usd, started_at, ended_at, stop_reason, created_at",
    )
    .eq("business_id", business.id)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Agent runs</h1>

      {(!runs || runs.length === 0) && (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No runs yet.
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        {runs?.map((r) => (
          <Link key={r.id as string} href={`/runs/${r.id as string}`}>
            <Card className="transition-colors hover:bg-accent/40">
              <CardContent className="flex items-center justify-between p-4 text-sm">
                <div>
                  <div className="font-medium">{(r.triggered_by as string) ?? "—"} run</div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(r.created_at as string).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-muted-foreground">
                    {r.step_count as number} steps · ${Number(r.cost_usd ?? 0).toFixed(4)}
                  </span>
                  <Badge variant={statusVariant(r.status as string)}>{r.status as string}</Badge>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

function statusVariant(s: string): "default" | "secondary" | "success" | "destructive" | "warning" {
  switch (s) {
    case "complete":
      return "success";
    case "running":
      return "warning";
    case "failed":
      return "destructive";
    case "cancelled":
      return "secondary";
    default:
      return "secondary";
  }
}
