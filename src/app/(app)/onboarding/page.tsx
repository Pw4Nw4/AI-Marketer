import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { BusinessForm } from "@/components/onboarding/business-form";
import { OnboardingSteps } from "@/components/onboarding/onboarding-steps";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = { title: "Get started" };

export default async function OnboardingStart() {
  const { user, supabase } = await requireUser();
  const { data: existing } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (existing) redirect("/onboarding/icp");

  return (
    <div className="mx-auto max-w-3xl space-y-6 lg:space-y-8">
      <OnboardingSteps current={1} />
      <PageHeader
        title="Tell us about your business"
        description="We'll use this to build your ideal customer profile and a 12-week marketing plan."
      />
      <Card>
        <CardContent className="sm:p-7">
          <BusinessForm />
        </CardContent>
      </Card>
    </div>
  );
}
