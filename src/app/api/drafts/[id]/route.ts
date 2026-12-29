import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { markdownToHtml } from "@/lib/email/message";
import type { TablesUpdate } from "@/lib/supabase/types";

const PatchBody = z.object({
  subject: z.string().min(1).max(200).optional(),
  body_markdown: z.string().min(1).max(10000).optional(),
  scheduled_at: z
    .string()
    .optional()
    .refine((value) => value === undefined || Number.isFinite(Date.parse(value)), {
      message: "scheduled_at must be ISO 8601",
    }),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = PatchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });

  const { data: existing } = await supabase
    .from("email_drafts")
    .select("id, status")
    .eq("id", id)
    .maybeSingle();
  if (!existing) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const status = (existing as { status: string }).status;
  if (status !== "pending_approval" && status !== "held") {
    return NextResponse.json(
      { error: "not_editable", message: `This draft is already ${status}.` },
      { status: 409 },
    );
  }

  const update: TablesUpdate<"email_drafts"> = {};
  if (parsed.data.subject !== undefined) update.subject = parsed.data.subject.trim();
  if (parsed.data.body_markdown !== undefined) {
    update.body_markdown = parsed.data.body_markdown.trim();
    update.body_html = markdownToHtml(parsed.data.body_markdown);
  }
  if (parsed.data.scheduled_at !== undefined) update.scheduled_at = parsed.data.scheduled_at;
  if (Object.keys(update).length === 0) return NextResponse.json({ ok: true });

  const { data, error } = await supabase
    .from("email_drafts")
    .update(update)
    .eq("id", id)
    .in("status", ["pending_approval", "held"])
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "not_editable" }, { status: 409 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { error } = await supabase.from("email_drafts").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
