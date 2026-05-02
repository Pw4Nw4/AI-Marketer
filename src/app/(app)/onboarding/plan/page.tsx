import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { PlanViewer } from "@/components/onboarding/plan-viewer";

export default async function OnboardingPlan() {
  const { user, supabase } = await requireUser();

  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: plan } = await supabase
    .from("marketing_plans")
    .select("*")
    .eq("business_id", business.id)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold">Your 12-week marketing plan</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Generated from your ICP. Approve to start your first agent run.
      </p>
      <div className="mt-8">
        <PlanViewer businessId={business.id as string} initialPlan={plan} />
      </div>
    </div>
  );
}
