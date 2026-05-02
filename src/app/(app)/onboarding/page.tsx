import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { BusinessForm } from "@/components/onboarding/business-form";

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
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold">Tell us about your business</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We&apos;ll use this to build your ideal customer profile and marketing plan.
      </p>
      <div className="mt-8">
        <BusinessForm />
      </div>
    </div>
  );
}
