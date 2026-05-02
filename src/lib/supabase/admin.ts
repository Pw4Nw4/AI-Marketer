import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "./types";

/**
 * Service-role Supabase client. Bypasses RLS.
 * Only use in trusted server-side code: cron-driven Edge Functions or internal /api routes
 * authorized via INTERNAL_AGENT_TICK_SECRET. NEVER expose to the browser.
 */
export function createAdminClient() {
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
