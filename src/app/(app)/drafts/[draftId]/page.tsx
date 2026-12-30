import { notFound, redirect } from "next/navigation";
import { Mail } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import { DraftEditor } from "@/components/drafts/draft-editor";
import { sendingEnabled } from "@/lib/env";
import { draftStatusTone, humanize } from "@/lib/ui/present";

export const metadata = { title: "Draft" };

export default async function DraftDetail({ params }: { params: Promise<{ draftId: string }> }) {
  const { draftId } = await params;
  const { user, supabase } = await requireUser();

  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: draft } = await supabase
    .from("email_drafts")
    .select(
      `
      *,
      lead:leads(id, company_name, contact_name, contact_email, fit_score, source_url)
    `,
    )
    .eq("id", draftId)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!draft) notFound();

  const status = draft.status as string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lead = draft.lead as any;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        backHref="/drafts"
        backLabel="All drafts"
        title={(draft.subject as string) || "Email draft"}
        description={
          <>
            To {lead?.contact_name ?? lead?.contact_email ?? "—"} · {lead?.company_name ?? "Unknown company"}
          </>
        }
        actions={
          <Badge variant={draftStatusTone(status)} className="px-3 py-1.5 text-xs">
            {humanize(status)}
          </Badge>
        }
      />

      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-foreground">
              <Mail className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">Draft content</h2>
          </div>
          {lead?.fit_score != null && (
            <span className="text-xs font-medium text-muted-foreground">Lead fit {lead.fit_score as number}</span>
          )}
        </div>
        <CardContent>
          <DraftEditor
            draftId={draft.id as string}
            initialSubject={draft.subject as string}
            initialBody={draft.body_markdown as string}
            status={status}
            holdReason={(draft.hold_reason as string | null) ?? null}
            recipient={lead?.contact_email ?? null}
            sending={sendingEnabled()}
          />
        </CardContent>
      </Card>
    </div>
  );
}
