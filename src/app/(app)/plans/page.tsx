import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/require-user";

export default async function PlansList() {
  const { user, supabase } = await requireUser();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: plans } = await supabase
    .from("marketing_plans")
    .select("id, version, title, status, created_at, budget_estimate")
    .eq("business_id", business.id)
    .order("version", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Marketing plans</h1>
        <Button asChild variant="outline">
          <Link href="/onboarding/plan">Generate new plan</Link>
        </Button>
      </div>

      {(!plans || plans.length === 0) && (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No plans yet.
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {plans?.map((p) => (
          <Link key={p.id as string} href={`/plans/${p.id as string}`}>
            <Card className="transition-colors hover:bg-accent/40">
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">{(p.title as string) ?? "Untitled plan"}</CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">v{p.version as number}</p>
                </div>
                <Badge variant={p.status === "active" ? "success" : "secondary"}>
                  {p.status as string}
                </Badge>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
