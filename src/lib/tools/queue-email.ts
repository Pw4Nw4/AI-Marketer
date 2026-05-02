import type { ToolDef } from "@/lib/agent/types";

export const queueEmailTool: ToolDef = {
  name: "queue_email",
  description:
    "Set a desired send time on a draft. The draft remains pending_approval — only a human approval moves it to 'approved' and makes send-tick pick it up.",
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
      .select("id, scheduled_at, status")
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) return { ok: false, error: "draft not found" };
    return { ok: true, result: data };
  },
};
