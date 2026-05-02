import { notFound, redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/require-user";
import { DraftEditor } from "@/components/drafts/draft-editor";

export default async function DraftDetail({ params }: { params: Promise<{ draftId: string }> }) {
  const { draftId } = await params;
  const { user, supabase } = await requireUser();

  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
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

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{draft.subject as string}</h1>
          <p className="text-sm text-muted-foreground">
            to {(draft.lead as any)?.contact_name ?? (draft.lead as any)?.contact_email ?? "—"} ·{" "}
            {(draft.lead as any)?.company_name}
          </p>
        </div>
        <Badge variant="outline">{draft.status as string}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Draft</CardTitle>
        </CardHeader>
        <CardContent>
          <DraftEditor
            draftId={draft.id as string}
            initialSubject={draft.subject as string}
            initialBody={draft.body_markdown as string}
            status={draft.status as string}
            recipient={(draft.lead as any)?.contact_email ?? null}
          />
        </CardContent>
      </Card>
    </div>
  );
}
