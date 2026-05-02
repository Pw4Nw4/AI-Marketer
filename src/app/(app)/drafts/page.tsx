import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/require-user";

export default async function DraftsPage() {
  const { user, supabase } = await requireUser();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: drafts } = await supabase
    .from("email_drafts")
    .select(
      `
      id, subject, status, created_at, scheduled_at,
      lead:leads(id, company_name, contact_name, contact_email)
    `,
    )
    .eq("business_id", business.id)
    .order("created_at", { ascending: false });

  const pending = (drafts ?? []).filter((d) => d.status === "pending_approval");
  const others = (drafts ?? []).filter((d) => d.status !== "pending_approval");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Drafts</h1>

      <Section title={`Pending approval (${pending.length})`} drafts={pending} />
      <Section title={`Other (${others.length})`} drafts={others} />
    </div>
  );
}

function Section({ title, drafts }: { title: string; drafts: any[] }) {
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      {drafts.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            None.
          </CardContent>
        </Card>
      )}
      {drafts.map((d) => (
        <Link key={d.id} href={`/drafts/${d.id}`}>
          <Card className="transition-colors hover:bg-accent/40">
            <CardContent className="flex items-center justify-between p-4 text-sm">
              <div>
                <div className="font-medium">{d.subject}</div>
                <div className="text-xs text-muted-foreground">
                  to {d.lead?.contact_name ?? d.lead?.contact_email ?? "—"} ·{" "}
                  {d.lead?.company_name}
                </div>
              </div>
              <Badge variant={statusVariant(d.status)}>{d.status}</Badge>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}

function statusVariant(s: string): "default" | "secondary" | "success" | "destructive" | "warning" {
  switch (s) {
    case "approved":
      return "default";
    case "sent":
      return "success";
    case "rejected":
    case "failed":
      return "destructive";
    case "pending_approval":
      return "warning";
    default:
      return "secondary";
  }
}
