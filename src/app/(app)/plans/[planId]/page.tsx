import { notFound, redirect } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import { formatDate, humanize, planStatusTone } from "@/lib/ui/present";

export const metadata = { title: "Marketing plan" };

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
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        backHref="/plans"
        backLabel="All plans"
        title={(plan.title as string) ?? "Marketing plan"}
        description={
          <>
            Version {plan.version as number}
            {plan.created_at ? ` · Created ${formatDate(plan.created_at as string)}` : ""}
          </>
        }
        actions={
          <Badge variant={planStatusTone(plan.status as string)} className="px-3 py-1.5 text-xs">
            {humanize(plan.status as string)}
          </Badge>
        }
      />
      <Card>
        <CardContent className="p-5 sm:p-8">
          {plan.markdown ? (
            <div className="rich-text">
              <ReactMarkdown>{plan.markdown as string}</ReactMarkdown>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No content.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
