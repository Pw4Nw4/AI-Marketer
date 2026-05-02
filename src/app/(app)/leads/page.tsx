import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/require-user";

export default async function LeadsPage() {
  const { user, supabase } = await requireUser();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: leads } = await supabase
    .from("leads")
    .select("id, company_name, contact_name, contact_title, contact_email, fit_score, status, created_at")
    .eq("business_id", business.id)
    .order("fit_score", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Leads</h1>
      {(!leads || leads.length === 0) && (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No leads yet. Run the agent from the dashboard to start prospecting.
          </CardContent>
        </Card>
      )}

      <div className="rounded-lg border">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-3">Company</th>
              <th className="p-3">Contact</th>
              <th className="p-3">Email</th>
              <th className="p-3">Fit</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {leads?.map((l) => (
              <tr key={l.id as string} className="border-b last:border-0 hover:bg-accent/30">
                <td className="p-3">
                  <Link href={`/leads/${l.id as string}`} className="font-medium underline-offset-4 hover:underline">
                    {(l.company_name as string) ?? "—"}
                  </Link>
                </td>
                <td className="p-3">
                  {(l.contact_name as string) ?? "—"}
                  {l.contact_title && (
                    <div className="text-xs text-muted-foreground">{l.contact_title as string}</div>
                  )}
                </td>
                <td className="p-3 text-muted-foreground">{(l.contact_email as string) ?? "—"}</td>
                <td className="p-3">{l.fit_score ?? "—"}</td>
                <td className="p-3">
                  <Badge variant={statusVariant(l.status as string)}>{l.status as string}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function statusVariant(s: string): "default" | "secondary" | "success" | "destructive" {
  switch (s) {
    case "qualified":
      return "success";
    case "contacted":
      return "default";
    case "replied":
      return "success";
    case "disqualified":
      return "destructive";
    default:
      return "secondary";
  }
}
