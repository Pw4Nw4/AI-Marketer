import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import { humanize, leadStatusTone, replyCategoryLabel, replyCategoryTone } from "@/lib/ui/present";

export const metadata = { title: "Leads" };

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
    .select("id, company_name, contact_name, contact_title, contact_email, fit_score, status, reply_category, created_at")
    .eq("business_id", business.id)
    .order("fit_score", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);

  const rows = leads ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        description="Companies the agent found, read, and scored against your ideal customer profile."
        actions={
          <Badge variant="outline" className="bg-card px-3 py-1.5 text-xs">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {rows.length} {rows.length === 1 ? "lead" : "leads"}
          </Badge>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No leads yet"
          description="Run the agent from the dashboard to start prospecting. Matching companies will land here with a fit score."
          action={
            <Button asChild size="sm">
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
          }
        />
      ) : (
        <>
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-sm">
                <thead>
                  <tr className="border-b border-border/80 bg-secondary/50 text-left text-[11px] font-semibold text-muted-foreground">
                    <th className="px-6 py-3.5 font-semibold">Company</th>
                    <th className="px-4 py-3.5 font-semibold">Contact</th>
                    <th className="px-4 py-3.5 font-semibold">Email</th>
                    <th className="px-4 py-3.5 font-semibold">Fit</th>
                    <th className="px-6 py-3.5 font-semibold">Status</th>
                    <th className="w-10 px-4 py-3.5" aria-label="Open" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((l) => (
                    <tr key={l.id as string} className="group border-b border-border/60 transition-colors last:border-0 hover:bg-accent/40">
                      <td className="px-6 py-4">
                        <Link href={`/leads/${l.id as string}`} className="flex w-fit items-center gap-3 rounded-lg">
                          <CompanyAvatar name={(l.company_name as string) ?? "?"} />
                          <span className="font-semibold text-ink underline-offset-4 group-hover:text-primary group-hover:underline">
                            {(l.company_name as string) ?? "—"}
                          </span>
                        </Link>
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-medium text-foreground">{(l.contact_name as string) ?? "—"}</div>
                        {l.contact_title && <div className="mt-0.5 text-xs text-muted-foreground">{l.contact_title as string}</div>}
                      </td>
                      <td className="px-4 py-4 text-[13px] text-muted-foreground">{(l.contact_email as string) ?? "—"}</td>
                      <td className="px-4 py-4">
                        <FitScore score={l.fit_score as number | null} />
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={leadStatusTone(l.status as string)}>{humanize(l.status as string)}</Badge>
                          {l.reply_category && (
                            <Badge variant={replyCategoryTone(l.reply_category as string)}>
                              {replyCategoryLabel(l.reply_category as string)}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <Link
                          href={`/leads/${l.id as string}`}
                          aria-label={`Open ${(l.company_name as string) ?? "lead"}`}
                          className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground/50 transition-colors hover:bg-white hover:text-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 group-hover:bg-white group-hover:text-primary"
                        >
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-3 md:hidden">
            {rows.map((l) => (
              <Link
                key={l.id as string}
                href={`/leads/${l.id as string}`}
                className="rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-colors hover:border-primary/25 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <CompanyAvatar name={(l.company_name as string) ?? "?"} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{(l.company_name as string) ?? "—"}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {(l.contact_name as string) ?? "—"}
                        {l.contact_title ? ` · ${l.contact_title as string}` : ""}
                      </p>
                    </div>
                  </div>
                  <FitScore score={l.fit_score as number | null} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-dashed border-border pt-3">
                  <Badge variant={leadStatusTone(l.status as string)}>{humanize(l.status as string)}</Badge>
                  {l.reply_category && (
                    <Badge variant={replyCategoryTone(l.reply_category as string)}>
                      {replyCategoryLabel(l.reply_category as string)}
                    </Badge>
                  )}
                  {l.contact_email && (
                    <span className="ml-auto truncate text-[11px] text-muted-foreground">{l.contact_email as string}</span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function CompanyAvatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  const palette = [
    "bg-accent text-accent-foreground",
    "bg-coral-soft text-coral-ink",
    "bg-success/10 text-success",
    "bg-iris-soft text-iris",
  ];
  const code = name.split("").reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return (
    <span
      aria-hidden="true"
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-[12px] font-bold ${palette[code % palette.length]}`}
    >
      {initials || "?"}
    </span>
  );
}

function FitScore({ score }: { score: number | null }) {
  if (score == null) return <span className="text-muted-foreground">—</span>;
  const width = Math.max(4, Math.min(100, score));
  const bar = score >= 80 ? "bg-success" : score >= 60 ? "bg-primary" : "bg-warning";
  return (
    <div className="flex items-center gap-2" aria-label={`Fit score ${score}`}>
      <span aria-hidden="true" className="w-6 text-right font-display text-[15px] font-semibold text-ink">
        {score}
      </span>
      <span aria-hidden="true" className="h-1.5 w-12 overflow-hidden rounded-full bg-secondary">
        <span className={`block h-full rounded-full ${bar}`} style={{ width: `${width}%` }} />
      </span>
    </div>
  );
}
