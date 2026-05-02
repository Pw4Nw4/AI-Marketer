import { notFound, redirect } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/require-user";

export default async function PlanDetail({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  const { user, supabase } = await requireUser();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: plan } = await supabase
    .from("marketing_plans")
    .select("*")
    .eq("id", planId)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!plan) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{(plan.title as string) ?? "Plan"}</h1>
          <p className="text-sm text-muted-foreground">Version {plan.version as number}</p>
        </div>
        <Badge variant={plan.status === "active" ? "success" : "secondary"}>
          {plan.status as string}
        </Badge>
      </div>
      <Card>
        <CardContent className="prose prose-sm max-w-none p-6 dark:prose-invert">
          {plan.markdown ? <ReactMarkdown>{plan.markdown as string}</ReactMarkdown> : <p>No content.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
