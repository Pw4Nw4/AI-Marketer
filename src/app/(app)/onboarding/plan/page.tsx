import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { PlanViewer } from "@/components/onboarding/plan-viewer";
import { OnboardingSteps } from "@/components/onboarding/onboarding-steps";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Marketing plan" };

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
    <div className="mx-auto max-w-3xl space-y-6 lg:space-y-8">
      <OnboardingSteps current={3} />
      <PageHeader
        title="Your 12-week marketing plan"
        description="Generated from your ideal customer profile. Approve it to start your first agent run."
      />
      <PlanViewer businessId={business.id as string} initialPlan={plan} />
    </div>
  );
}
