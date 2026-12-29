import { redirect } from "next/navigation";
import { Building2, SlidersHorizontal } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import { BusinessSettingsForm } from "@/components/settings/business-settings-form";
import { AutopilotSettingsForm } from "@/components/settings/autopilot-settings-form";
import { getAutopilotReadiness } from "@/lib/autopilot";
import { loadSendingCredentials } from "@/lib/email/providers";

export const metadata = { title: "Settings" };

const BUSINESS_SETTINGS_FIELDS =
  "id, name, website_url, industry, description, primary_offer, pricing_model, target_region, daily_agent_budget_usd, autopilot_enabled, sending_paused, autopilot_daily_email_limit, autopilot_min_fit_score, mailing_address, sender_name, sender_email, allowed_link_domains, email_provider, usesend_base_url, smtp_host, smtp_port, smtp_security, smtp_username, imap_enabled, imap_host, imap_port, imap_security, imap_username, imap_mailbox, imap_last_checked_at, imap_last_error";

export default async function SettingsPage() {
  const { user, supabase } = await requireUser();
  const { data: businessRow } = await supabase
    .from("businesses")
    .select(BUSINESS_SETTINGS_FIELDS)
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!businessRow) redirect("/onboarding");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const business = businessRow as any;
  const credentials = await loadSendingCredentials(String(business.id));
  const readiness = await getAutopilotReadiness(supabase, business, credentials);

  return (
    <div className="mx-auto max-w-4xl space-y-6 lg:space-y-8">
      <PageHeader
        title="Settings"
        description="Choose how F09 Reach sends email, catches replies, and represents your business."
      />

      <Card>
        <div className="flex items-start gap-3.5 border-b border-border/70 px-5 py-5 sm:px-6">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
            <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-[20px] font-semibold tracking-[-0.025em] text-ink">Autopilot &amp; sending</h2>
            <p className="mt-0.5 text-sm leading-6 text-muted-foreground">
              Set the pace, pick a provider, and decide how replies reach F09 Reach.
            </p>
          </div>
        </div>
        <CardContent>
          <AutopilotSettingsForm
            business={{
              ...business,
              has_usesend_api_key: !!credentials.usesend_api_key,
              has_usesend_webhook_secret: !!credentials.usesend_webhook_secret,
              has_smtp_password: !!credentials.smtp_password,
              has_imap_password: !!credentials.imap_password,
            }}
            readiness={readiness}
          />
        </CardContent>
      </Card>

      <Card>
        <div className="flex items-start gap-3.5 border-b border-border/70 px-5 py-5 sm:px-6">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-coral-soft text-coral-ink">
            <Building2 className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-[20px] font-semibold tracking-[-0.025em] text-ink">Business profile</h2>
            <p className="mt-0.5 text-sm leading-6 text-muted-foreground">
              The agent uses these details to shape your ideal customer profile and email copy.
            </p>
          </div>
        </div>
        <CardContent>
          <BusinessSettingsForm business={business} />
        </CardContent>
      </Card>
    </div>
  );
}
