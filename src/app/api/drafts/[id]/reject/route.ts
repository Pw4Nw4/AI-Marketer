import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .from("email_drafts")
    .update({
      status: "rejected",
      auto_approved: false,
      approval_required: true,
      hold_reason: null,
      scheduled_at: null,
    })
    .eq("id", id)
    .in("status", ["pending_approval", "held"])
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "not_found_or_already_processed" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
