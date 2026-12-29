import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, FileText, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/require-user";
import { formatDate, humanize, planStatusTone } from "@/lib/ui/present";

export const metadata = { title: "Marketing plans" };

export default async function PlansList() {
  const { user, supabase } = await requireUser();
  const { data: business } = await supabase
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) redirect("/onboarding");

  const { data: plans } = await supabase
    .from("marketing_plans")
    .select("id, version, title, status, created_at, budget_estimate")
    .eq("business_id", business.id)
    .order("version", { ascending: false });

  const rows = plans ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 lg:space-y-8">
      <PageHeader
        title="Marketing plans"
        description="Your 12-week strategy, grounded in your ideal customer profile."
        actions={
          <Button asChild>
            <Link href="/onboarding/plan">
              <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />
              Generate new plan
            </Link>
          </Button>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="No plans yet"
          description="Generate a 12-week plan with channels, content pillars, a weekly calendar, and a budget estimate."
          action={
            <Button asChild size="sm">
              <Link href="/onboarding/plan">Generate a plan</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {rows.map((p) => (
            <Link
              key={p.id as string}
              href={`/plans/${p.id as string}`}
              className="group block rounded-2xl border border-border/80 bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-lift focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20 sm:p-5"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent text-accent-foreground">
                    <FileText className="h-[20px] w-[20px]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-[18px] font-semibold tracking-[-0.025em] text-ink transition-colors group-hover:text-primary">
                      {(p.title as string) ?? "Untitled plan"}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Version {p.version as number}
                      {p.created_at ? ` · ${formatDate(p.created_at as string)}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <Badge variant={planStatusTone(p.status as string)}>{humanize(p.status as string)}</Badge>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="hidden h-4 w-4 text-muted-foreground/40 transition-colors group-hover:text-primary sm:block"
                  />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
