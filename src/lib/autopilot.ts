import { z } from "zod";
import { env, searchProvider } from "@/lib/env";
import { normalizeAllowedDomains } from "@/lib/email/pre-send";
import {
  loadSendingCredentials,
  providerStatus,
  type ProviderBusiness,
  type SendingCredentials,
} from "@/lib/email/providers";

export const DEFAULT_AUTOPILOT_DAILY_LIMIT = 20;
export const DEFAULT_AUTOPILOT_MIN_FIT_SCORE = 70;

export type BusinessSendingFields = ProviderBusiness & {
  id: string;
  name?: string | null;
  website_url?: string | null;
  mailing_address?: string | null;
  sender_name?: string | null;
  sender_email?: string | null;
  autopilot_enabled?: boolean | null;
  sending_paused?: boolean | null;
  autopilot_daily_email_limit?: number | null;
  autopilot_min_fit_score?: number | null;
  autopilot_last_run_at?: string | null;
  allowed_link_domains?: string[] | null;
};

const emailSchema = z.string().email().max(320);
const PLACEHOLDER_SENDER_DOMAINS = [
  "example.com",
  "example.org",
  "example.net",
  "yourdomain.com",
  "yourdomain.example",
];

export function isUsableSenderEmail(email: string | null | undefined): boolean {
  const value = (email ?? "").trim().toLowerCase();
  if (!emailSchema.safeParse(value).success) return false;
  const domain = value.split("@")[1] ?? "";
  return !PLACEHOLDER_SENDER_DOMAINS.some((bad) => domain === bad || domain.endsWith(`.${bad}`));
}

export function effectiveSender(business: Partial<BusinessSendingFields>): {
  email: string;
  name: string;
} {
  return {
    email: (business.sender_email?.trim() || env.DEFAULT_FROM_EMAIL).toLowerCase(),
    name: business.sender_name?.trim() || env.DEFAULT_FROM_NAME,
  };
}

export function normalizeDomainSettings(values: string[] | null | undefined): string[] {
  return normalizeAllowedDomains(values);
}

export type AutopilotCheck = { id: string; ok: boolean; label: string };
export type AutopilotReadiness = {
  ready: boolean;
  checks: AutopilotCheck[];
  missing: string[];
};

/**
 * Check whether a business can safely run Autopilot. The Supabase client can
 * be either the user-scoped server client or the service-role client.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getAutopilotReadiness(
  supabase: any,
  business: BusinessSendingFields,
  credentialsOverride?: SendingCredentials,
): Promise<AutopilotReadiness> {
  const { data: activeIcp } = await supabase
    .from("icp_profiles")
    .select("id")
    .eq("business_id", business.id)
    .eq("is_active", true)
    .maybeSingle();

  const sender = effectiveSender(business);
  const credentials = credentialsOverride ?? (await loadSendingCredentials(business.id));
  const provider = providerStatus(business, credentials);
  const checks: AutopilotCheck[] = [
    { id: "icp", ok: !!activeIcp, label: "An active ideal customer profile" },
    {
      id: "mailing_address",
      ok: !!(business.mailing_address ?? "").trim(),
      label: "A business mailing address for the email footer",
    },
    {
      id: "sender",
      ok: isUsableSenderEmail(sender.email),
      label: "A usable sender email (not @example.com)",
    },
    {
      id: "provider",
      ok: provider.ok,
      label: provider.ok ? provider.label : provider.missing.join("; ") || provider.label,
    },
    {
      id: "search",
      ok: searchProvider() !== null,
      label: "SERPER_API_KEY or TAVILY_API_KEY set on the server for lead search",
    },
  ];
  const missing = checks.filter((c) => !c.ok).map((c) => c.label);
  return { ready: missing.length === 0, checks, missing };
}
