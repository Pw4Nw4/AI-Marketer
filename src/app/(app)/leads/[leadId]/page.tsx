import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/require-user";

export default async function LeadDetail({ params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await params;
  const { user, supabase } = await requireUser();

  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: lead } = await supabase
    .from("leads")
    .select("*")
    .eq("id", leadId)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!lead) notFound();

  const { data: drafts } = await supabase
    .from("email_drafts")
    .select("id, subject, status, created_at")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{(lead.company_name as string) ?? "Lead"}</h1>
          <p className="text-sm text-muted-foreground">
            {[lead.contact_name as string, lead.contact_title as string].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Badge variant="outline">Fit {lead.fit_score ?? "—"}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Source</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {lead.source_url && (
            <a
              href={lead.source_url as string}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline-offset-4 hover:underline"
            >
              {lead.source_url as string}
            </a>
          )}
          {lead.contact_email && <div>Email: {lead.contact_email as string}</div>}
          {lead.fit_reasoning && (
            <div className="text-muted-foreground">Fit: {lead.fit_reasoning as string}</div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Evidence</CardTitle>
        </CardHeader>
        <CardContent>
          <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
            {JSON.stringify(lead.evidence ?? {}, null, 2)}
          </pre>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Drafts</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {(!drafts || drafts.length === 0) && <p className="text-muted-foreground">No drafts.</p>}
          {drafts?.map((d) => (
            <Link
              key={d.id as string}
              href={`/drafts/${d.id as string}`}
              className="flex items-center justify-between rounded-md border p-3 hover:bg-accent/40"
            >
              <span>{(d.subject as string) ?? "(no subject)"}</span>
              <Badge variant="secondary">{d.status as string}</Badge>
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
