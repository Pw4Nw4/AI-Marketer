import type { ToolDef } from "@/lib/agent/types";

export const queueEmailTool: ToolDef = {
  name: "queue_email",
  description:
    "Manual mode only: set a desired send time for a draft that is pending approval or held. The draft remains pending approval; only the operator can approve it. Do not call this for Autopilot drafts, which are scheduled automatically.",
  input_schema: {
    type: "object",
    properties: {
      draft_id: { type: "string" },
      scheduled_at: {
        type: "string",
        description: "ISO 8601 datetime for the desired send time.",
      },
    },
    required: ["draft_id", "scheduled_at"],
  },
  async handler(input, ctx) {
    const { supabase, businessId } = ctx;
    const draftId = String(input.draft_id);
    const scheduledAt = String(input.scheduled_at);
    if (!Number.isFinite(Date.parse(scheduledAt))) {
      return { ok: false, error: "scheduled_at must be ISO 8601" };
    }

    const { data, error } = await supabase
      .from("email_drafts")
      .update({ scheduled_at: scheduledAt })
      .eq("id", draftId)
      .eq("business_id", businessId)
      .eq("auto_approved", false)
      .in("status", ["pending_approval", "held"])
      .select("id, scheduled_at, status")
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) {
      return {
        ok: false,
        error: "draft not found or not editable (Autopilot drafts are scheduled automatically)",
      };
    }
    return { ok: true, result: data };
  },
};
